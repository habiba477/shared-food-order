-- Akeela Phase 2 database update. Run once in Supabase Dashboard > SQL Editor after supabase/schema.sql.
-- This file combines the Phase 2 feature migrations and the RLS/privilege/order persistence fix.

-- Phase 2 additions. Run once in Supabase SQL Editor after the original schema.

alter table public.profiles
  add column if not exists phone text,
  add column if not exists default_delivery_address jsonb;

alter table public.cart_items
  add column if not exists group_id text references public.group_orders(id) on delete cascade;
create index if not exists idx_cart_items_group on public.cart_items(group_id, updated_at);

-- Group members can read each other's selections for the shared group summary.
drop policy if exists "Users manage own cart" on public.cart_items;
drop policy if exists "Users read own cart" on public.cart_items;
drop policy if exists "Group members read shared carts" on public.cart_items;
drop policy if exists "Users insert own cart" on public.cart_items;
drop policy if exists "Users update own cart" on public.cart_items;
drop policy if exists "Users delete own cart" on public.cart_items;
create policy "Users read own cart" on public.cart_items for select to authenticated
using (user_id = (select auth.uid()));
create policy "Group members read shared carts" on public.cart_items for select to authenticated
using (group_id is not null and public.is_group_member(group_id));
create policy "Users insert own cart" on public.cart_items for insert to authenticated
with check (user_id = (select auth.uid()) and (group_id is null or public.is_group_member(group_id)));
create policy "Users update own cart" on public.cart_items for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and (group_id is null or public.is_group_member(group_id)));
create policy "Users delete own cart" on public.cart_items for delete to authenticated
using (user_id = (select auth.uid()));

create table if not exists public.complaints (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(trim(subject)) between 3 and 80),
  message text not null check (char_length(trim(message)) between 10 and 2000),
  image_path text,
  image_paths text[] not null default '{}'::text[],
  status text not null default 'Received',
  created_at timestamptz not null default now()
);
create index if not exists idx_complaints_user on public.complaints(user_id, created_at desc);
alter table public.complaints enable row level security;
drop policy if exists "Users submit own complaints" on public.complaints;
create policy "Users submit own complaints" on public.complaints for insert to authenticated
with check (user_id = (select auth.uid()));
drop policy if exists "Users read own complaints" on public.complaints;
create policy "Users read own complaints" on public.complaints for select to authenticated
using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('complaint-attachments', 'complaint-attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "Users upload own complaint attachments" on storage.objects;
create policy "Users upload own complaint attachments" on storage.objects for insert to authenticated
with check (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users read own complaint attachments" on storage.objects;
create policy "Users read own complaint attachments" on storage.objects for select to authenticated
using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users update own complaint attachments" on storage.objects;
create policy "Users update own complaint attachments" on storage.objects for update to authenticated
using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);


-- Order tracking listens for status changes made by the service/provider workflow.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;


-- -----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists saved_addresses jsonb not null default '[]'::jsonb,
  add column if not exists default_address_id text;

update public.profiles
set saved_addresses = jsonb_build_array(default_delivery_address || jsonb_build_object('id', 'legacy-default', 'label', coalesce(default_delivery_address ->> 'label', 'Home'))),
    default_address_id = 'legacy-default'
where default_delivery_address is not null
  and (saved_addresses is null or saved_addresses = '[]'::jsonb);

update public.profiles
set saved_addresses = '[]'::jsonb
where saved_addresses is null;

alter table public.profiles enable row level security;
drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated
using ((select auth.uid()) = id);
drop policy if exists "Insert own profile" on public.profiles;
create policy "Insert own profile" on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);


-- -----------------------------------------------------------------------------

alter table public.complaints
  add column if not exists image_paths text[] not null default '{}'::text[];

update public.complaints
set image_paths = array[image_path]
where image_path is not null
  and coalesce(array_length(image_paths, 1), 0) = 0;


-- -----------------------------------------------------------------------------

-- Cloud persistence fixes for Akeela.
-- Run after the original schema and the three Phase 2 migrations.

create table if not exists public.complaints (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(trim(subject)) between 3 and 80),
  message text not null check (char_length(trim(message)) between 10 and 2000),
  image_path text,
  image_paths text[] not null default '{}'::text[],
  status text not null default 'Received',
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists address text,
  add column if not exists saved_addresses jsonb not null default '[]'::jsonb,
  add column if not exists default_address_id text;

alter table public.orders
  add column if not exists demo_tracking boolean not null default false;

alter table public.complaints
  add column if not exists image_paths text[] not null default '{}'::text[];

-- Table privileges are required in addition to row-level security policies.
grant usage on schema public to anon, authenticated;
grant usage on schema storage to authenticated;
grant select, insert, update, delete on table storage.objects to authenticated;
grant select on table storage.buckets to authenticated;
grant select on table public.restaurants, public.menu_items to anon, authenticated;
grant select, insert, update, delete on table
  public.profiles,
  public.cart_items,
  public.group_orders,
  public.group_members,
  public.orders,
  public.order_items,
  public.complaints
  to authenticated;

-- RLS remains enabled; these policies restrict each operation to the signed-in user
-- or to group membership where shared group data is required.
alter table public.profiles enable row level security;
alter table public.cart_items enable row level security;
alter table public.group_orders enable row level security;
alter table public.group_members enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.complaints enable row level security;

-- Account/profile rows.
drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists "Insert own profile" on public.profiles;
create policy "Insert own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Personal cart rows and shared group-cart reads.
drop policy if exists "Users manage own cart" on public.cart_items;
drop policy if exists "Users read own cart" on public.cart_items;
drop policy if exists "Group members read shared carts" on public.cart_items;
drop policy if exists "Users insert own cart" on public.cart_items;
drop policy if exists "Users update own cart" on public.cart_items;
drop policy if exists "Users delete own cart" on public.cart_items;
create policy "Users read own cart" on public.cart_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Group members read shared carts" on public.cart_items for select to authenticated
  using (group_id is not null and public.is_group_member(group_id));
create policy "Users insert own cart" on public.cart_items for insert to authenticated
  with check (user_id = (select auth.uid()) and (group_id is null or public.is_group_member(group_id)));
create policy "Users update own cart" on public.cart_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (group_id is null or public.is_group_member(group_id)));
create policy "Users delete own cart" on public.cart_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Orders: users may create, read and update only their own orders.
drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users create own orders" on public.orders;
create policy "Users create own orders" on public.orders for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users update own orders" on public.orders;
create policy "Users update own orders" on public.orders for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Order items are accessible only when the parent order belongs to the user.
drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())));
drop policy if exists "Users update own order items" on public.order_items;
create policy "Users update own order items" on public.order_items for update to authenticated
  using (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())))
  with check (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())));
drop policy if exists "Users create own order items" on public.order_items;
create policy "Users create own order items" on public.order_items for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())));

-- Complaints may be inserted and safely retried using the same client-generated ID.
drop policy if exists "Users submit own complaints" on public.complaints;
create policy "Users submit own complaints" on public.complaints for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users read own complaints" on public.complaints;
create policy "Users read own complaints" on public.complaints for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users update own complaints" on public.complaints;
create policy "Users update own complaints" on public.complaints for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Private complaint-image storage, scoped to the current user's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('complaint-attachments', 'complaint-attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload own complaint attachments" on storage.objects;
create policy "Users upload own complaint attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users read own complaint attachments" on storage.objects;
create policy "Users read own complaint attachments" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users update own complaint attachments" on storage.objects;
create policy "Users update own complaint attachments" on storage.objects for update to authenticated
  using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users delete own complaint attachments" on storage.objects;
create policy "Users delete own complaint attachments" on storage.objects for delete to authenticated
  using (bucket_id = 'complaint-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Keep demo order updates available to the history and tracking screens after a restart.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
