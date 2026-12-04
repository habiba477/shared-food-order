-- Adds the location and fee fields needed by the restaurant map and checkout.
-- The coordinates below are approximate demo-area centres, not verified venue pins.
alter table public.restaurants
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_source text,
  add column if not exists delivery_time text,
  add column if not exists opening_hours text,
  add column if not exists delivery_fee integer,
  add column if not exists service_fee integer;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'restaurants_latitude_range_check') then
    alter table public.restaurants add constraint restaurants_latitude_range_check
      check (latitude is null or latitude between -90 and 90);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'restaurants_longitude_range_check') then
    alter table public.restaurants add constraint restaurants_longitude_range_check
      check (longitude is null or longitude between -180 and 180);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'restaurants_delivery_fee_nonnegative_check') then
    alter table public.restaurants add constraint restaurants_delivery_fee_nonnegative_check
      check (delivery_fee is null or delivery_fee >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'restaurants_service_fee_nonnegative_check') then
    alter table public.restaurants add constraint restaurants_service_fee_nonnegative_check
      check (service_fee is null or service_fee >= 0);
  end if;
end $$;

update public.restaurants set latitude = 30.01, longitude = 31.49, location_source = 'demo-district', delivery_time = '25–35 min', opening_hours = '10:00 AM – 11:00 PM' where id = 'p1' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.10, longitude = 31.64, location_source = 'demo-district', delivery_time = '35–45 min', opening_hours = '12:00 PM – 12:00 AM' where id = 'p2' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.12, longitude = 31.61, location_source = 'demo-district', delivery_time = '15–25 min', opening_hours = '8:00 AM – 2:00 AM' where id = 'p3' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.01, longitude = 31.49, location_source = 'demo-district', delivery_time = '40–50 min', opening_hours = '1:00 PM – 11:00 PM' where id = 'p4' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.10, longitude = 31.64, location_source = 'demo-district', delivery_time = '25–35 min', opening_hours = '12:00 PM – 1:00 AM' where id = 'p5' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.12, longitude = 31.61, location_source = 'demo-district', delivery_time = '20–30 min', opening_hours = '9:00 AM – 9:00 PM' where id = 'p6' and latitude is null and longitude is null;
update public.restaurants set latitude = 30.01, longitude = 31.43, location_source = 'demo-district', delivery_time = '30–40 min', opening_hours = '12:00 PM – 11:00 PM' where id = 'p7' and latitude is null and longitude is null;
