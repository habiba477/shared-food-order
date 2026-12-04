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
