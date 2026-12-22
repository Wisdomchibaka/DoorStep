-- Secure shop discovery and make publication conditional on trusted admin approval.
-- Existing published shops intentionally enter pending review; shop data and status
-- are preserved, but they are not public until reviewed.
--
-- Rollback: restore the prior storefront/view and RLS definitions before removing
-- these objects. Export approval_status/reviewed_at/reviewed_by first if decisions
-- must be retained. Do not rollback by automatically marking shops approved.

alter table public.shops
  add column if not exists approval_status text not null default 'pending'
    check (approval_status in ('pending','approved','rejected')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

create table if not exists doorstep_private.shop_public_directory (
  id uuid primary key references public.shops(id) on delete cascade,
  name text not null,
  slug text not null,
  story text not null,
  tagline text not null,
  logo_url text,
  cover_url text,
  location text not null,
  shop_type text not null,
  phone text,
  whatsapp text,
  email text,
  sourcing_note text not null,
  published_at timestamptz,
  created_at timestamptz not null
);
alter table doorstep_private.shop_public_directory enable row level security;
revoke all on doorstep_private.shop_public_directory from public,anon,authenticated;
grant select on doorstep_private.shop_public_directory to anon,authenticated;
drop policy if exists shop_public_directory_read on doorstep_private.shop_public_directory;
create policy shop_public_directory_read on doorstep_private.shop_public_directory
  for select to anon,authenticated using (true);
grant usage on schema doorstep_private to anon;

create or replace function doorstep_private.sync_shop_public_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from doorstep_private.shop_public_directory where id=old.id;
    return old;
  end if;

  if new.status='published' and new.approval_status='approved' then
    insert into doorstep_private.shop_public_directory(
      id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,
      phone,whatsapp,email,sourcing_note,published_at,created_at
    ) values (
      new.id,new.name,new.slug,new.story,new.tagline,new.logo_url,new.cover_url,
      new.location,new.shop_type,
      case when new.show_phone then new.phone end,
      case when new.show_whatsapp then new.whatsapp end,
      case when new.show_email then new.email end,
      new.sourcing_note,new.published_at,new.created_at
    )
    on conflict(id) do update set
      name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
      logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
      shop_type=excluded.shop_type,phone=excluded.phone,whatsapp=excluded.whatsapp,
      email=excluded.email,sourcing_note=excluded.sourcing_note,
      published_at=excluded.published_at,created_at=excluded.created_at;
  else
    delete from doorstep_private.shop_public_directory where id=new.id;
  end if;

  return new;
end $$;
revoke all on function doorstep_private.sync_shop_public_directory() from public,anon,authenticated;
drop trigger if exists sync_shop_public_directory on public.shops;
create trigger sync_shop_public_directory
  after insert or delete or update of
    name,slug,story,tagline,logo_url,cover_url,location,shop_type,status,
    phone,whatsapp,email,show_phone,show_whatsapp,show_email,sourcing_note,published_at,approval_status
  on public.shops
  for each row execute function doorstep_private.sync_shop_public_directory();

insert into doorstep_private.shop_public_directory(
  id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,
  phone,whatsapp,email,sourcing_note,published_at,created_at
)
select id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,
  case when show_phone then phone end,
  case when show_whatsapp then whatsapp end,
  case when show_email then email end,
  sourcing_note,published_at,created_at
from public.shops
where status='published' and approval_status='approved'
on conflict(id) do update set
  name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
  logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
  shop_type=excluded.shop_type,phone=excluded.phone,whatsapp=excluded.whatsapp,
  email=excluded.email,sourcing_note=excluded.sourcing_note,
  published_at=excluded.published_at,created_at=excluded.created_at;
delete from doorstep_private.shop_public_directory d
where not exists(
  select 1 from public.shops s
  where s.id=d.id and s.status='published' and s.approval_status='approved'
);

-- Clients no longer query shops for public or private fields. Writes remain
-- column-scoped and row policies continue to enforce ownership.
revoke all on public.shops from public,anon,authenticated;
grant select(id) on public.shops to authenticated;
grant insert(owner_id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,
  phone,whatsapp,email,show_phone,show_whatsapp,show_email,sourcing_note)
  on public.shops to authenticated;
grant update(name,slug,story,tagline,logo_url,cover_url,location,shop_type,
  phone,whatsapp,email,show_phone,show_whatsapp,show_email,sourcing_note)
  on public.shops to authenticated;
grant delete on public.shops to authenticated;

drop policy if exists doorstep_shops_read on public.shops;
drop policy if exists doorstep_shops_admin_read on public.shops;
drop policy if exists doorstep_shops_admin_update on public.shops;
create policy doorstep_shops_read on public.shops for select to anon,authenticated
  using (
    exists(select 1 from doorstep_private.shop_public_directory d where d.id=shops.id)
    or owner_id=(select auth.uid())
  );
create policy doorstep_shops_admin_read on public.shops for select to authenticated
  using ((select doorstep_private.is_admin()));
create policy doorstep_shops_admin_update on public.shops for update to authenticated
  using ((select doorstep_private.is_admin()))
  with check ((select doorstep_private.is_admin()));

drop view if exists public.shop_rating_summary;
drop view if exists public.shop_storefront;
create view public.shop_storefront
  with (security_invoker=true,security_barrier=true) as
select id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,
  phone,whatsapp,email,sourcing_note,published_at,created_at
from doorstep_private.shop_public_directory;
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

create or replace view public.shop_owner_details
  with (security_barrier=true) as
select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,
  s.location,s.shop_type,s.status,s.approval_status,s.phone,s.whatsapp,s.email,
  s.show_phone,s.show_whatsapp,s.show_email,s.sourcing_note,s.published_at,s.created_at
from public.shops s
where s.owner_id=(select auth.uid()) or (select doorstep_private.is_admin());
revoke all on public.shop_owner_details from public,anon,authenticated;
grant select on public.shop_owner_details to authenticated;

create or replace view public.shop_rating_summary
  with (security_invoker=true,security_barrier=true) as
select p.shop_id,round(avg(r.rating)::numeric,1) as average_rating,count(*)::bigint as review_count
from public.product_reviews r
join public.products p on p.id=r.product_id
join public.shop_storefront s on s.id=p.shop_id
where not r.is_hidden and p.status='active'
group by p.shop_id;
revoke all on public.shop_rating_summary from public,anon,authenticated;
grant select on public.shop_rating_summary to anon,authenticated;

-- Approval is independent of the existing draft/published/paused lifecycle.
create or replace function public.publish_shop(p_shop uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.shops%rowtype;
begin
  select * into s from public.shops where id=p_shop for update;
  if not found or s.owner_id<>(select auth.uid()) then
    raise exception 'Shop not found or not owned by you' using errcode='42501';
  end if;
  if btrim(s.name)='' or btrim(s.location)='' then
    raise exception 'Add a shop name and location before publishing' using errcode='23514';
  end if;
  if coalesce(btrim(s.phone),'')='' and coalesce(btrim(s.whatsapp),'')='' and coalesce(btrim(s.email),'')='' then
    raise exception 'Add at least one contact method before publishing' using errcode='23514';
  end if;
  if not exists(select 1 from public.categories c where c.shop_id=p_shop) then
    raise exception 'Add at least one shop category before publishing' using errcode='23514';
  end if;
  update public.shops
  set status='published',
      approval_status=case when approval_status='rejected' then 'pending' else approval_status end,
      reviewed_at=case when approval_status='rejected' then null else reviewed_at end,
      reviewed_by=case when approval_status='rejected' then null else reviewed_by end,
      published_at=coalesce(published_at,now()),updated_at=now()
  where id=p_shop;
end $$;
revoke all on function public.publish_shop(uuid) from public,anon;
grant execute on function public.publish_shop(uuid) to authenticated;

create or replace function public.set_shop_status(p_shop uuid,p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare admin_user boolean := (select doorstep_private.is_admin());
begin
  if p_status not in ('paused','published') then raise exception 'Invalid shop status'; end if;
  if not admin_user and not exists(
    select 1 from public.shops where id=p_shop and owner_id=(select auth.uid())
  ) then
    raise exception 'Shop not found or not owned by you' using errcode='42501';
  end if;
  if p_status='published' and not admin_user then
    perform public.publish_shop(p_shop);
  else
    update public.shops set status=p_status,updated_at=now() where id=p_shop;
    if not found then raise exception 'Shop not found' using errcode='42501'; end if;
  end if;
end $$;
revoke all on function public.set_shop_status(uuid,text) from public,anon;
grant execute on function public.set_shop_status(uuid,text) to authenticated;

create or replace function public.review_shop_application(p_shop uuid,p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select doorstep_private.is_admin()) then
    raise exception 'Admin required' using errcode='42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected' using errcode='22023';
  end if;
  update public.shops
  set approval_status=p_decision,reviewed_at=now(),reviewed_by=(select auth.uid()),updated_at=now()
  where id=p_shop;
  if not found then raise exception 'Shop not found' using errcode='P0002'; end if;
end $$;
revoke all on function public.review_shop_application(uuid,text) from public,anon;
grant execute on function public.review_shop_application(uuid,text) to authenticated;

create or replace function public.admin_reassign_shop_owner(p_shop uuid,p_new_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select doorstep_private.is_admin()) then
    raise exception 'Admin required' using errcode='42501';
  end if;
  update public.shops set owner_id=p_new_owner,updated_at=now() where id=p_shop;
  if not found then raise exception 'Shop not found' using errcode='P0002'; end if;
end $$;
revoke all on function public.admin_reassign_shop_owner(uuid,uuid) from public,anon;
grant execute on function public.admin_reassign_shop_owner(uuid,uuid) to authenticated;

-- Public category/product rows must belong to a shop in the approved projection.
grant execute on function doorstep_private.owns_shop(uuid),doorstep_private.owns_product(uuid) to anon;

drop policy if exists doorstep_categories_read on public.categories;
drop policy if exists doorstep_categories_admin_read on public.categories;
create policy doorstep_categories_read on public.categories for select to anon,authenticated
  using (
    exists(select 1 from doorstep_private.shop_public_directory d where d.id=shop_id)
    or doorstep_private.owns_shop(shop_id)
  );
create policy doorstep_categories_admin_read on public.categories for select to authenticated
  using ((select doorstep_private.is_admin()));

drop policy if exists doorstep_products_read on public.products;
drop policy if exists doorstep_products_admin_read on public.products;
create policy doorstep_products_read on public.products for select to anon,authenticated
  using (
    (status='active' and exists(select 1 from doorstep_private.shop_public_directory d where d.id=shop_id))
    or doorstep_private.owns_shop(shop_id)
  );
create policy doorstep_products_admin_read on public.products for select to authenticated
  using ((select doorstep_private.is_admin()));

drop policy if exists doorstep_photos_read on public.product_photos;
drop policy if exists doorstep_photos_admin_read on public.product_photos;
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
  using (
    exists(select 1 from public.products p join doorstep_private.shop_public_directory d on d.id=p.shop_id
      where p.id=product_id and p.status='active')
    or exists(select 1 from public.market_listings l join doorstep_private.shop_public_directory d on d.id=l.shop_id
      where l.product_id=product_photos.product_id and l.active)
    or doorstep_private.owns_product(product_id)
  );
create policy doorstep_photos_admin_read on public.product_photos for select to authenticated
  using ((select doorstep_private.is_admin()));

drop policy if exists doorstep_variants_read on public.product_variants;
drop policy if exists doorstep_variants_admin_read on public.product_variants;
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
  using (
    exists(select 1 from public.products p join doorstep_private.shop_public_directory d on d.id=p.shop_id
      where p.id=product_id and p.status='active')
    or exists(select 1 from public.market_listings l join doorstep_private.shop_public_directory d on d.id=l.shop_id
      where l.product_id=product_variants.product_id and l.active)
    or doorstep_private.owns_product(product_id)
  );
create policy doorstep_variants_admin_read on public.product_variants for select to authenticated
  using ((select doorstep_private.is_admin()));

drop policy if exists doorstep_promotions_read on public.promotions;
create policy doorstep_promotions_read on public.promotions for select to anon,authenticated
  using (
    is_active and starts_at<=now() and ends_at>now()
    and exists(select 1 from doorstep_private.shop_public_directory d where d.id=shop_id)
  );

drop policy if exists doorstep_product_reviews_read on public.product_reviews;
create policy doorstep_product_reviews_read on public.product_reviews for select to anon,authenticated
  using (
    not is_hidden and exists(
      select 1 from public.products p
      join doorstep_private.shop_public_directory d on d.id=p.shop_id
      where p.id=product_id and p.status='active'
    )
  );
drop policy if exists doorstep_product_reviews_admin_read on public.product_reviews;
create policy doorstep_product_reviews_admin_read on public.product_reviews for select to authenticated
  using ((select doorstep_private.is_admin()));

drop policy if exists product_price_tiers_read on public.product_price_tiers;
create policy product_price_tiers_read on public.product_price_tiers for select to anon,authenticated
  using (
    exists(select 1 from public.products p
      join doorstep_private.shop_public_directory d on d.id=p.shop_id
      where p.id=product_price_tiers.product_id and p.status='active')
    or doorstep_private.owns_product(product_id)
  );
drop policy if exists product_price_tiers_admin_read on public.product_price_tiers;
create policy product_price_tiers_admin_read on public.product_price_tiers for select to authenticated
  using ((select doorstep_private.is_admin()));

-- Continue filtering the other public marketplace projections by approval.
create or replace view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
       p.created_at,p.updated_at,p.unit,p.min_order_qty,p.allow_resale,p.min_resale_price_mwk,
       p.show_supplier,p.resale_fulfillment,p.resale_paused,
       case when p.show_supplier and source_shop.status='published'
         and source_shop.approval_status='approved' then source_shop.name else null end as supplier_name,
       coalesce((select jsonb_agg(jsonb_build_object('min_qty',t.min_qty,'price_mwk',t.price_mwk) order by t.min_qty)
                 from public.product_price_tiers t where t.product_id=p.id),'[]'::jsonb) as bulk_prices
from public.products p
join public.shops selling_shop on selling_shop.id=p.shop_id
left join public.shops source_shop on source_shop.id=p.source_shop_id
where (
  p.status='active' and not p.resale_paused and selling_shop.status='published'
  and selling_shop.approval_status='approved' and selling_shop.shop_type='retail'
) or selling_shop.owner_id=auth.uid() or doorstep_private.is_admin();
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

drop policy if exists market_offers_read on public.market_offers;
create policy market_offers_read on public.market_offers for select to authenticated using (
  doorstep_private.is_admin()
  or doorstep_private.shop_team(shop_id)
  or (active and doorstep_private.retail_buyer_access()
      and exists(select 1 from doorstep_private.shop_public_directory d where d.id=shop_id and d.shop_type='wholesale'))
);

drop policy if exists market_offer_tiers_read on public.market_offer_tiers;
create policy market_offer_tiers_read on public.market_offer_tiers for select to authenticated using (
  exists(select 1 from public.market_offers o
    where o.id=offer_id and (
      doorstep_private.is_admin() or doorstep_private.shop_team(o.shop_id)
      or (o.active and doorstep_private.retail_buyer_access()
          and exists(select 1 from doorstep_private.shop_public_directory d
            where d.id=o.shop_id and d.shop_type='wholesale'))
    ))
);

drop policy if exists market_listings_read on public.market_listings;
create policy market_listings_read on public.market_listings for select to authenticated using (
  doorstep_private.is_admin()
  or doorstep_private.shop_team(shop_id)
  or (active and exists(select 1 from doorstep_private.shop_public_directory d
    where d.id=shop_id and d.shop_type='retail'))
);

create or replace view public.market_offer_availability with (security_barrier=true) as
select o.id as offer_id,o.shop_id,o.sku_id,s.product_id,
       greatest(0,b.on_hand-b.reserved) as available_units,
       floor(greatest(0,b.on_hand-b.reserved)::numeric/o.units_per_pack)::integer as available_packs
from public.market_offers o
join public.market_skus s on s.id=o.sku_id
join public.market_balances b on b.shop_id=o.shop_id and b.sku_id=o.sku_id
join doorstep_private.shop_public_directory supplier on supplier.id=o.shop_id
where o.active and supplier.shop_type='wholesale'
  and (doorstep_private.is_admin() or doorstep_private.retail_buyer_access() or doorstep_private.shop_team(o.shop_id));
revoke all on public.market_offer_availability from public,anon,authenticated;
grant select on public.market_offer_availability to authenticated;

create or replace view public.stage_d_retail_listings with (security_barrier=true) as
select l.listing_id,l.product_id,l.shop_id,l.sku_id,l.retail_price_mwk,
       coalesce(nullif(l.retail_description,''),p.description) as description,
       p.title,p.unit,p.category_id,p.min_order_qty,
       greatest(0,coalesce(b.on_hand-b.reserved,0))::integer as stock,
       photo.url as photo
from public.market_listings l
join public.products p on p.id=l.product_id
join doorstep_private.shop_public_directory retail_shop on retail_shop.id=l.shop_id
left join public.market_balances b on b.shop_id=l.shop_id and b.sku_id=l.sku_id
left join lateral (
  select ph.url from public.product_photos ph where ph.product_id=p.id order by ph.sort_order limit 1
) photo on true
where l.active and retail_shop.shop_type='retail';
revoke all on public.stage_d_retail_listings from public,anon,authenticated;
grant select on public.stage_d_retail_listings to anon,authenticated;

-- Database-level transaction guards prevent SECURITY DEFINER checkout routines
-- from placing orders against a shop that is not publicly approved.
create or replace function doorstep_private.require_approved_order_shop()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not doorstep_private.is_service_or_admin()
    and not exists(select 1 from public.shops s where s.id=new.shop_id
      and s.status='published' and s.approval_status='approved') then
    raise exception 'Shop is not approved and available for orders' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function doorstep_private.require_approved_order_shop() from public,anon,authenticated;
drop trigger if exists require_approved_order_shop on public.orders;
create trigger require_approved_order_shop before insert on public.orders
  for each row execute function doorstep_private.require_approved_order_shop();

create or replace function doorstep_private.require_approved_market_purchase_shops()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not doorstep_private.is_service_or_admin() and (
    not exists(select 1 from public.shops s where s.id=new.buyer_shop_id
      and s.status='published' and s.approval_status='approved')
    or not exists(select 1 from public.shops s where s.id=new.supplier_shop_id
      and s.status='published' and s.approval_status='approved')
  ) then
    raise exception 'Buyer and supplier shops must be approved and available' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function doorstep_private.require_approved_market_purchase_shops() from public,anon,authenticated;
drop trigger if exists require_approved_market_purchase_shops on public.market_purchases;
create trigger require_approved_market_purchase_shops before insert on public.market_purchases
  for each row execute function doorstep_private.require_approved_market_purchase_shops();
