-- Work plan Phase 4.1 and 4.4: vendor product photos and stall booking.
-- Not applied yet. Run it after 20261130000000_events.sql (it uses public.events, public.is_admin()
-- and public.set_updated_at() from that migration).
--
-- Assumptions to check once the schema is exported (work plan 1.6):
--   * An approved vendor is a profiles row with role = 'vendor' (the app already treats it that way).
--   * vendor_id columns point at auth.users(id), the vendor's login, not at a vendor_profiles row.

-- ---------------------------------------------------------------------------
-- Helper: is this user an approved vendor?
-- ---------------------------------------------------------------------------
create or replace function public.is_approved_vendor(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'vendor'
  );
$$;

revoke all on function public.is_approved_vendor(uuid) from public;
grant execute on function public.is_approved_vendor(uuid) to authenticated;

-- ===========================================================================
-- 4.1 Vendor photos
-- ===========================================================================
-- Files live in the private vendor-photos bucket under {vendor_id}/...; this table holds one row per file.
-- Anyone logged in can manage photos in their own folder, so applicants can add photos before review.

create table if not exists public.vendor_photos (
  id            uuid primary key default gen_random_uuid(),
  vendor_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  storage_path  text not null unique,
  caption       text check (caption is null or length(caption) <= 200),
  created_at    timestamptz not null default now(),
  -- The file must be inside the vendor's own folder.
  constraint vendor_photos_path_in_own_folder check (storage_path like vendor_id::text || '/%')
);

create index if not exists vendor_photos_vendor_id_idx on public.vendor_photos (vendor_id, created_at);

-- Cap photos per vendor (the upload screen uses the same number: MAX_PHOTOS in src/vendorPhotos.js).
create or replace function public.vendor_photos_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.vendor_photos where vendor_id = new.vendor_id) >= 12 then
    raise exception 'You can upload up to 12 photos. Delete one to add another.';
  end if;
  return new;
end;
$$;

drop trigger if exists vendor_photos_limit on public.vendor_photos;
create trigger vendor_photos_limit
  before insert on public.vendor_photos
  for each row execute function public.vendor_photos_limit();

alter table public.vendor_photos enable row level security;

grant select, insert, update, delete on public.vendor_photos to authenticated;

drop policy if exists "Vendors read own photos, admins read all" on public.vendor_photos;
create policy "Vendors read own photos, admins read all"
  on public.vendor_photos for select
  to authenticated
  using (vendor_id = auth.uid() or public.is_admin());

drop policy if exists "Vendors add own photos" on public.vendor_photos;
create policy "Vendors add own photos"
  on public.vendor_photos for insert
  to authenticated
  with check (vendor_id = auth.uid());

drop policy if exists "Vendors edit own captions" on public.vendor_photos;
create policy "Vendors edit own captions"
  on public.vendor_photos for update
  to authenticated
  using (vendor_id = auth.uid())
  with check (vendor_id = auth.uid());

drop policy if exists "Vendors delete own photos, admins delete any" on public.vendor_photos;
create policy "Vendors delete own photos, admins delete any"
  on public.vendor_photos for delete
  to authenticated
  using (vendor_id = auth.uid() or public.is_admin());

-- Storage: private bucket, 5 MB JPG/PNG/WebP. The first folder in the path must be the user's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vendor-photos', 'vendor-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Vendors upload to own photo folder" on storage.objects;
create policy "Vendors upload to own photo folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'vendor-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Vendors read own photos, admins read all" on storage.objects;
create policy "Vendors read own photos, admins read all"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'vendor-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "Vendors delete own photos, admins delete any" on storage.objects;
create policy "Vendors delete own photos, admins delete any"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vendor-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- ===========================================================================
-- 4.4 Stall bookings
-- ===========================================================================
-- Vendors book and cancel through the book_stall / cancel_stall_booking functions below, never by
-- writing to the table directly. Admins confirm, cancel and mark bookings paid with normal updates.
-- A trigger enforces the rules (approved vendor, published upcoming event, capacity) for every path.

create table if not exists public.stall_bookings (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  vendor_id   uuid not null references auth.users (id) on delete cascade,
  status      text not null default 'requested'
              check (status in ('requested', 'confirmed', 'cancelled')),
  paid        boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One active (not cancelled) booking per vendor per event.
create unique index if not exists stall_bookings_one_active_per_vendor
  on public.stall_bookings (event_id, vendor_id)
  where status <> 'cancelled';

create index if not exists stall_bookings_vendor_id_idx on public.stall_bookings (vendor_id);

drop trigger if exists stall_bookings_set_updated_at on public.stall_bookings;
create trigger stall_bookings_set_updated_at
  before update on public.stall_bookings
  for each row execute function public.set_updated_at();

-- Runs whenever a booking becomes active (new, or reopened after a cancellation).
-- SECURITY DEFINER so the capacity count sees every vendor's bookings, not just the caller's.
create or replace function public.stall_bookings_enforce_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ev public.events%rowtype;
  taken integer;
begin
  if new.status = 'cancelled' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'cancelled' and old.event_id = new.event_id then
    return new;  -- requested -> confirmed, or a paid change: no new stall is used
  end if;

  if not public.is_approved_vendor(new.vendor_id) then
    raise exception 'Only approved vendors can book stalls.';
  end if;

  -- Lock the event row so two bookings at the same moment can't both take the last stall.
  select * into ev from public.events where id = new.event_id for update;
  if not found then
    raise exception 'That event does not exist.';
  end if;
  if ev.status <> 'published' then
    raise exception 'Stall booking is only open for published events.';
  end if;
  if coalesce(ev.end_at, ev.start_at) < now() then
    raise exception 'This event has already finished.';
  end if;
  if ev.stall_capacity is null then
    raise exception 'Stall booking is not open for this event yet.';
  end if;

  select count(*) into taken
  from public.stall_bookings
  where event_id = new.event_id and status <> 'cancelled' and id <> new.id;

  if taken >= ev.stall_capacity then
    raise exception 'Sorry, all stalls for this event are booked.';
  end if;

  return new;
end;
$$;

drop trigger if exists stall_bookings_enforce_rules on public.stall_bookings;
create trigger stall_bookings_enforce_rules
  before insert or update on public.stall_bookings
  for each row execute function public.stall_bookings_enforce_rules();

alter table public.stall_bookings enable row level security;

grant select, update on public.stall_bookings to authenticated;

drop policy if exists "Vendors read own bookings, admins read all" on public.stall_bookings;
create policy "Vendors read own bookings, admins read all"
  on public.stall_bookings for select
  to authenticated
  using (vendor_id = auth.uid() or public.is_admin());

drop policy if exists "Admins update bookings" on public.stall_bookings;
create policy "Admins update bookings"
  on public.stall_bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Vendor: request a stall. Returns the new booking.
create or replace function public.book_stall(p_event_id uuid)
returns public.stall_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  booking public.stall_bookings;
begin
  if auth.uid() is null then
    raise exception 'Please log in to book a stall.';
  end if;

  insert into public.stall_bookings (event_id, vendor_id)
  values (p_event_id, auth.uid())
  returning * into booking;

  return booking;
exception
  when unique_violation then
    raise exception 'You already have a booking for this event.';
end;
$$;

-- Vendor: cancel their own booking while it's still a request.
-- Confirmed bookings may already be paid, so those go through the admin team.
create or replace function public.cancel_stall_booking(p_booking_id uuid)
returns public.stall_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  booking public.stall_bookings;
begin
  update public.stall_bookings
  set status = 'cancelled'
  where id = p_booking_id and vendor_id = auth.uid() and status = 'requested'
  returning * into booking;

  if not found then
    raise exception 'Only booking requests that have not been confirmed can be cancelled here. Please contact us.';
  end if;

  return booking;
end;
$$;

-- Stalls taken per published event, so vendors can see what's left without reading other bookings.
create or replace function public.stall_availability()
returns table (event_id uuid, stalls_taken integer)
language sql
stable
security definer
set search_path = public
as $$
  select b.event_id, count(*)::integer
  from public.stall_bookings b
  join public.events e on e.id = b.event_id
  where b.status <> 'cancelled' and e.status = 'published'
  group by b.event_id;
$$;

revoke all on function public.book_stall(uuid) from public;
revoke all on function public.cancel_stall_booking(uuid) from public;
revoke all on function public.stall_availability() from public;
grant execute on function public.book_stall(uuid) to authenticated;
grant execute on function public.cancel_stall_booking(uuid) to authenticated;
grant execute on function public.stall_availability() to authenticated;
