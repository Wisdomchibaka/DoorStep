-- These owner-executed, security-barrier views expose only explicitly public columns.
create or replace view public.public_profiles with (security_barrier=true) as
 select id,full_name,avatar_url,home_area,is_verified from public.profiles;
revoke all on public.public_profiles from public,anon,authenticated;
grant select on public.public_profiles to anon,authenticated;

create or replace view public.driver_rating_summary with (security_barrier=true) as
 select j.driver_id,
 case when j.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end as rating_group,
 round(avg(r.rating)::numeric,2) as average_rating,count(*) as review_count
 from public.reviews r join public.jobs j on j.id=r.job_id
 where not r.is_hidden and j.status='completed'
 group by j.driver_id,case when j.vehicle_type='kabaza' then 'motorbike' else 'car_truck' end;
revoke all on public.driver_rating_summary from public,anon,authenticated;
grant select on public.driver_rating_summary to anon,authenticated;

-- Invoker view respects underlying policies and automatically excludes departed trips.
create or replace view public.active_listings with (security_invoker=true) as
 select l.id,l.vehicle_id,l.vehicle_type,l.listing_mode,l.origin_rank,l.destination,l.departure_at,
 l.price_mwk,l.is_negotiable,(l.is_pinned and coalesce(l.pinned_until>now(),false)) as is_pinned,
 v.owner_id,v.plate,v.photo_url,v.capacity,v.capacity_note
 from public.listings l join public.vehicles v on v.id=l.vehicle_id
 where l.status='active' and (l.listing_mode='standing_rank' or l.departure_at>now());
revoke all on public.active_listings from public,anon,authenticated;
grant select on public.active_listings to anon,authenticated;

-- Display prices use the same best-discount rule as checkout, including variant prices.
create or replace view public.product_catalog_prices with (security_invoker=true) as
 with base as (
  select p.id as product_id,p.shop_id,null::uuid as variant_id,p.price_mwk as base_price_mwk
  from public.products p where p.status='active'
  union all
  select p.id,p.shop_id,v.id,v.price_mwk from public.products p
  join public.product_variants v on v.product_id=p.id where p.status='active'
 )
 select b.product_id,b.variant_id,b.base_price_mwk,
 greatest(1,round(b.base_price_mwk*(100-coalesce(d.discount,0))/100.0)::bigint) as price_mwk
 from base b left join lateral (
  select max(x.discount_pct) as discount from public.promotions x
  where x.shop_id=b.shop_id and (x.product_id is null or x.product_id=b.product_id)
   and x.is_active and x.starts_at<=now() and x.ends_at>now()
 ) d on true;
revoke all on public.product_catalog_prices from public,anon,authenticated;
grant select on public.product_catalog_prices to anon,authenticated;
