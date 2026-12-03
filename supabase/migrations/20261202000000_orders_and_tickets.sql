-- Work plan Phase 5.2 and Phase 6: orders, tickets and ticket scanning.
-- Not applied yet. Run it after 20261130000000_events.sql (it uses public.events, public.is_admin()
-- and public.set_updated_at() from that migration).
--
-- Customers never write to these tables. Orders are created by the create-checkout Edge Function and
-- tickets by the payment webhook (Phase 5.3 / 5.4), both using the service role, which bypasses RLS.
-- Admins mark tickets used only through redeem_ticket() below.

-- ===========================================================================
-- Ticket codes
-- ===========================================================================
-- 12 characters from a 32-letter alphabet without look-alikes (no 0/O or 1/I), e.g. 7KQM4TXR9WHC: 60 random bits,
-- so codes can't be guessed, but still short enough to type in by hand if a phone screen is cracked.
-- Stored without separators; the app shows them as 7KQM-4TXR-9WHC and accepts either form.
-- gen_random_uuid() is cryptographically random. Bytes 6 and 8 of a v4 UUID hold fixed version and
-- variant bits, so only the other bytes are used. 256 is a multiple of 32, so every character is equally likely.
create or replace function public.generate_ticket_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- exactly 32 characters
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  positions constant integer[] := array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14];
  code text := '';
  pos integer;
begin
  foreach pos in array positions loop
    code := code || substr(chars, (get_byte(bytes, pos) % 32) + 1, 1);
  end loop;
  return code;
end;
$$;

-- Normalise what a scanner or a person typed: upper case, separators and spaces removed.
create or replace function public.normalize_ticket_code(raw text)
returns text
language sql
immutable
as $$
  select regexp_replace(upper(coalesce(raw, '')), '[^A-Z0-9]', '', 'g');
$$;

-- ===========================================================================
-- 5.2 Orders
-- ===========================================================================
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete restrict,
  event_id      uuid not null references public.events (id) on delete restrict,
  quantity      integer not null check (quantity between 1 and 20),
  -- Total charged, in rand. Always worked out on the server from events.ticket_price, never sent by the browser.
  amount        numeric(10, 2) not null check (amount >= 0),
  status        text not null default 'pending'
                check (status in ('pending', 'paid', 'failed', 'refunded')),
  provider      text,            -- 'payfast' | 'yoco' | 'stripe', once chosen (work plan 5.1)
  provider_ref  text,            -- the provider's payment / session id
  paid_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- The webhook looks orders up by the provider's reference, and the same payment must never match two orders.
create unique index if not exists orders_provider_ref_key
  on public.orders (provider, provider_ref)
  where provider_ref is not null;

create index if not exists orders_user_id_idx on public.orders (user_id, created_at desc);
create index if not exists orders_event_id_status_idx on public.orders (event_id, status);

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

grant select on public.orders to authenticated;

drop policy if exists "Customers read own orders, admins read all" on public.orders;
create policy "Customers read own orders, admins read all"
  on public.orders for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ===========================================================================
-- 5.2 Tickets
-- ===========================================================================
create table if not exists public.tickets (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete restrict,
  event_id    uuid not null references public.events (id) on delete restrict,
  user_id     uuid not null references auth.users (id) on delete restrict,
  code        text not null unique default public.generate_ticket_code()
              check (code ~ '^[A-Z0-9]{12}$'),
  status      text not null default 'valid'
              check (status in ('valid', 'used', 'void')),
  used_at     timestamptz,
  used_by     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint tickets_used_has_time check (status <> 'used' or used_at is not null)
);

create index if not exists tickets_user_id_idx on public.tickets (user_id);
create index if not exists tickets_order_id_idx on public.tickets (order_id);
create index if not exists tickets_event_id_status_idx on public.tickets (event_id, status);

alter table public.tickets enable row level security;

grant select on public.tickets to authenticated;

drop policy if exists "Customers read own tickets, admins read all" on public.tickets;
create policy "Customers read own tickets, admins read all"
  on public.tickets for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- A refunded order voids its unused tickets, so they fail at the gate.
create or replace function public.orders_void_tickets_on_refund()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'refunded' and old.status <> 'refunded' then
    update public.tickets set status = 'void' where order_id = new.id and status = 'valid';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_void_tickets_on_refund on public.orders;
create trigger orders_void_tickets_on_refund
  after update of status on public.orders
  for each row execute function public.orders_void_tickets_on_refund();

-- ===========================================================================
-- Issue tickets for a paid order (called by the payment webhook, Phase 5.4)
-- ===========================================================================
-- Marks the order paid and creates one ticket per quantity. Safe to call more than once for the same
-- order (providers resend webhooks): the order row is locked and tickets are only created the first time.
-- Service role only; never callable from the browser.
create or replace function public.issue_tickets_for_order(p_order_id uuid, p_provider_ref text default null)
returns setof public.tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  ord public.orders%rowtype;
begin
  select * into ord from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found.', p_order_id;
  end if;
  if ord.status in ('failed', 'refunded') then
    raise exception 'Order % is %, so no tickets can be issued.', p_order_id, ord.status;
  end if;

  if ord.status = 'pending' then
    update public.orders
    set status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref)
    where id = p_order_id;
  end if;

  if not exists (select 1 from public.tickets where order_id = p_order_id) then
    insert into public.tickets (order_id, event_id, user_id)
    select ord.id, ord.event_id, ord.user_id
    from generate_series(1, ord.quantity);
  end if;

  return query select * from public.tickets where order_id = p_order_id order by created_at, id;
end;
$$;

revoke all on function public.issue_tickets_for_order(uuid, text) from public, anon, authenticated;
grant execute on function public.issue_tickets_for_order(uuid, text) to service_role;

-- ===========================================================================
-- Phase 6: redeem a ticket at the gate
-- ===========================================================================
-- Admin only. The ticket is marked used in a single conditional UPDATE, so if two phones scan the same
-- ticket at the same moment, exactly one gets "valid" and the other gets "already used".
--
-- Returns jsonb: { result, code, ticket_id, event_id, event_title, used_at }
--   result = 'valid'        ticket accepted and now marked used
--          | 'already_used' scanned before (used_at says when)
--          | 'wrong_event'  real ticket, but for another event (event_title says which)
--          | 'void'         refunded or cancelled
--          | 'invalid'      no ticket has this code
create or replace function public.redeem_ticket(p_code text, p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized text := public.normalize_ticket_code(p_code);
  t public.tickets%rowtype;
  title text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can scan tickets.';
  end if;

  update public.tickets
  set status = 'used', used_at = now(), used_by = auth.uid()
  where code = normalized and event_id = p_event_id and status = 'valid'
  returning * into t;

  if found then
    select e.title into title from public.events e where e.id = t.event_id;
    return jsonb_build_object(
      'result', 'valid', 'code', t.code, 'ticket_id', t.id,
      'event_id', t.event_id, 'event_title', title, 'used_at', t.used_at
    );
  end if;

  select * into t from public.tickets where code = normalized;
  if not found then
    return jsonb_build_object('result', 'invalid', 'code', normalized);
  end if;

  select e.title into title from public.events e where e.id = t.event_id;
  return jsonb_build_object(
    'result', case
                when t.event_id <> p_event_id then 'wrong_event'
                when t.status = 'used' then 'already_used'
                else 'void'
              end,
    'code', t.code, 'ticket_id', t.id,
    'event_id', t.event_id, 'event_title', title, 'used_at', t.used_at
  );
end;
$$;

revoke all on function public.redeem_ticket(text, uuid) from public, anon;
grant execute on function public.redeem_ticket(text, uuid) to authenticated;
