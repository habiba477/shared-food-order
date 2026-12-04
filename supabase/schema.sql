-- Akeela database schema
-- Run this file once in Supabase Dashboard -> SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_path text,
  phone text,
  address text,
  default_delivery_address jsonb,
  saved_addresses jsonb not null default '[]'::jsonb,
  default_address_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''))
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = excluded.email,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users for each row execute procedure public.handle_new_user();

create table if not exists public.restaurants (
  id text primary key,
  name text not null,
  cuisine text not null,
  description text not null default '',
  address text not null default '',
  image_path text,
  latitude double precision constraint restaurants_latitude_range_check check (latitude is null or latitude between -90 and 90),
  longitude double precision constraint restaurants_longitude_range_check check (longitude is null or longitude between -180 and 180),
  location_source text,
  delivery_time text,
  opening_hours text,
  delivery_fee integer constraint restaurants_delivery_fee_nonnegative_check check (delivery_fee is null or delivery_fee >= 0),
  service_fee integer constraint restaurants_service_fee_nonnegative_check check (service_fee is null or service_fee >= 0),
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'Other',
  price numeric(10,2) not null check (price >= 0),
  image_path text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_orders (
  id text primary key,
  invitation_code text not null unique,
  group_name text not null check (char_length(trim(group_name)) between 3 and 40),
  provider_id text not null references public.restaurants(id),
  deadline text not null default '',
  deadline_at timestamptz not null,
  delivery_notes text not null default '',
  organizer_id uuid not null references auth.users(id) on delete cascade,
  organizer_name text not null,
  status text not null default 'Open' check (status in ('Open', 'Finalized', 'Cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id text not null references public.group_orders(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.cart_items (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  menu_item_id text not null references public.menu_items(id),
  item_name text not null,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  group_id text references public.group_orders(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id text not null references public.restaurants(id),
  total_amount numeric(10,2) not null default 0 check (total_amount >= 0),
  status text not null default 'Order placed',
  demo_tracking boolean not null default false,
  delivery_address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  menu_item_id text references public.menu_items(id),
  item_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_group_orders_organizer on public.group_orders(organizer_id);
create index if not exists idx_group_members_user on public.group_members(user_id);
create index if not exists idx_cart_items_user on public.cart_items(user_id);
create index if not exists idx_orders_user on public.orders(user_id, created_at desc);

create or replace function public.is_group_member(target_group_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = target_group_id and gm.user_id = auth.uid()
  );
$$;

create or replace function public.can_join_group(target_group_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_orders go
    where go.id = target_group_id and go.status = 'Open' and go.deadline_at > now()
  );
$$;

create or replace function public.lookup_group_by_code(target_code text)
returns table (
  id text,
  invitation_code text,
  group_name text,
  provider_id text,
  deadline text,
  deadline_at timestamptz,
  delivery_notes text,
  organizer_id uuid,
  organizer_name text,
  status text
)
language sql stable security definer set search_path = public as $$
  select go.id, go.invitation_code, go.group_name, go.provider_id, go.deadline,
         go.deadline_at, go.delivery_notes, go.organizer_id, go.organizer_name, go.status
  from public.group_orders go
  where go.invitation_code = upper(trim(target_code))
    and go.status = 'Open'
    and go.deadline_at > now();
$$;

revoke all on function public.is_group_member(text) from public, anon;
revoke all on function public.can_join_group(text) from public, anon;
revoke all on function public.lookup_group_by_code(text) from public, anon;
grant execute on function public.is_group_member(text) to authenticated;
grant execute on function public.can_join_group(text) to authenticated;
grant execute on function public.lookup_group_by_code(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.menu_items enable row level security;
alter table public.group_orders enable row level security;
alter table public.group_members enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Insert own profile" on public.profiles;
create policy "Insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Anyone can read restaurants" on public.restaurants;
create policy "Anyone can read restaurants" on public.restaurants for select to anon, authenticated using (true);
drop policy if exists "Anyone can read menu items" on public.menu_items;
create policy "Anyone can read menu items" on public.menu_items for select to anon, authenticated using (true);

drop policy if exists "Members can read group orders" on public.group_orders;
create policy "Members can read group orders" on public.group_orders for select to authenticated
using (organizer_id = (select auth.uid()) or public.is_group_member(id));
drop policy if exists "Users can create own group orders" on public.group_orders;
create policy "Users can create own group orders" on public.group_orders for insert to authenticated
with check (organizer_id = (select auth.uid()));
drop policy if exists "Organizers can update group orders" on public.group_orders;
create policy "Organizers can update group orders" on public.group_orders for update to authenticated
using (organizer_id = (select auth.uid())) with check (organizer_id = (select auth.uid()));
drop policy if exists "Organizers can delete group orders" on public.group_orders;
create policy "Organizers can delete group orders" on public.group_orders for delete to authenticated
using (organizer_id = (select auth.uid()));

drop policy if exists "Members can read group members" on public.group_members;
create policy "Members can read group members" on public.group_members for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_group_member(group_id)
  or exists (select 1 from public.group_orders go where go.id = group_members.group_id and go.organizer_id = (select auth.uid()))
);
drop policy if exists "Users can join as themselves" on public.group_members;
create policy "Users can join as themselves" on public.group_members for insert to authenticated
with check (user_id = (select auth.uid()) and public.can_join_group(group_id));
drop policy if exists "Users update own membership" on public.group_members;
create policy "Users update own membership" on public.group_members for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users can leave own membership" on public.group_members;
create policy "Users can leave own membership" on public.group_members for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users manage own cart" on public.cart_items;
create policy "Users manage own cart" on public.cart_items for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users create own orders" on public.orders;
create policy "Users create own orders" on public.orders for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users update own orders" on public.orders;
create policy "Users update own orders" on public.orders for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items for select to authenticated using (exists (
  select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())
));
drop policy if exists "Users update own order items" on public.order_items;
create policy "Users update own order items" on public.order_items for update to authenticated
using (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())))
with check (exists (select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())));
drop policy if exists "Users create own order items" on public.order_items;
create policy "Users create own order items" on public.order_items for insert to authenticated with check (exists (
  select 1 from public.orders o where o.id = order_items.order_id and o.user_id = (select auth.uid())
));

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('restaurant-images', 'restaurant-images', true) on conflict (id) do nothing;

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar" on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users read own avatar" on storage.objects;
create policy "Users read own avatar" on storage.objects for select to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar" on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Public can read restaurant images" on storage.objects;
create policy "Public can read restaurant images" on storage.objects for select to anon, authenticated
using (bucket_id = 'restaurant-images');

-- Realtime keeps open group screens current while online. Offline devices still pull on reconnect.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_orders') then
    alter publication supabase_realtime add table public.group_orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_members') then
    alter publication supabase_realtime add table public.group_members;
  end if;
end $$;
