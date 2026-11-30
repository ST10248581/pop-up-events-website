-- Work plan Phase 3.1: events table, row-level security and the event-images bucket.
-- Not applied yet. Run it in the Supabase SQL editor (or `npx supabase db push`) once we have access.
-- Assumes public.profiles(id uuid, role text), which the app already reads.

-- ---------------------------------------------------------------------------
-- Helper: is the current user an admin?
-- SECURITY DEFINER so it can read profiles even once RLS is on there (Phase 1.7 reuses it).
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (length(trim(title)) > 0),
  category         text,
  description      text,
  venue            text,
  start_at         timestamptz not null,
  end_at           timestamptz,
  image_url        text,
  ticket_price     numeric(10, 2) check (ticket_price >= 0),
  ticket_capacity  integer check (ticket_capacity >= 0),
  stall_price      numeric(10, 2) check (stall_price >= 0),
  stall_capacity   integer check (stall_capacity >= 0),
  status           text not null default 'draft'
                   check (status in ('draft', 'published', 'cancelled')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint events_end_after_start check (end_at is null or end_at >= start_at)
);

create index if not exists events_status_start_at_idx on public.events (status, start_at);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: the public sees published (and cancelled, so old links show a notice);
-- admins see and change everything.
-- ---------------------------------------------------------------------------
alter table public.events enable row level security;

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;

drop policy if exists "Public can read published events" on public.events;
create policy "Public can read published events"
  on public.events for select
  to anon, authenticated
  using (status in ('published', 'cancelled') or public.is_admin());

drop policy if exists "Admins can insert events" on public.events;
create policy "Admins can insert events"
  on public.events for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update events" on public.events;
create policy "Admins can update events"
  on public.events for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete events" on public.events;
create policy "Admins can delete events"
  on public.events for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage: event-images bucket (public read, admin write, 5 MB images only)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Admins can upload event images" on storage.objects;
create policy "Admins can upload event images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-images' and public.is_admin());

drop policy if exists "Admins can update event images" on storage.objects;
create policy "Admins can update event images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-images' and public.is_admin())
  with check (bucket_id = 'event-images' and public.is_admin());

drop policy if exists "Admins can delete event images" on storage.objects;
create policy "Admins can delete event images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-images' and public.is_admin());
