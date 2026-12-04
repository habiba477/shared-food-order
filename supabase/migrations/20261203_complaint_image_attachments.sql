alter table public.complaints
  add column if not exists image_paths text[] not null default '{}'::text[];

update public.complaints
set image_paths = array[image_path]
where image_path is not null
  and coalesce(array_length(image_paths, 1), 0) = 0;
