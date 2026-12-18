-- Doorstep uses integer MWK and UTC-aware timestamps throughout.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create schema if not exists doorstep_private;
revoke all on schema doorstep_private from public, anon, authenticated;
grant usage on schema doorstep_private to authenticated, service_role;

-- Guard type creation so the foundational migration can be repeated on a clean-compatible schema.
do $$ begin
  if to_regtype('public.order_stage') is null then
    create type public.order_stage as enum ('ordered','packed','with_courier','arrived','received','cancelled');
    create type public.shipment_status as enum ('pending','approved','rejected');
    create type public.product_status as enum ('draft','active','archived');
    create type public.vehicle_type as enum ('kabaza','car','minibus','truck_1t','truck_2t','truck_3t');
    create type public.listing_mode as enum ('scheduled','standing_rank');
    create type public.listing_status as enum ('draft','active','paused','closed');
    create type public.request_type as enum ('kabaza_ride','intercity_lift','parcel','cargo_1t','cargo_2t','cargo_3t');
    create type public.request_status as enum ('open','accepted','closed','cancelled');
    create type public.job_status as enum ('accepted','in_progress','completed','cancelled');
    create type public.payment_method as enum ('pay_on_delivery','airtel_money','tnm_mpamba');
    create type public.payment_purpose as enum ('order','contact_unlock','weekly_pass','pin_shop','pin_listing');
    create type public.payment_status as enum ('pending','paid','failed','refunded');
    create type public.review_tag as enum ('on_time','safe','careful_with_goods');
  end if;
end $$;
