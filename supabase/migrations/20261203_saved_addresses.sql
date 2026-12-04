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
