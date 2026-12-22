-- Destructive: permanently removes wholesale/warehouse configuration, catalogs,
-- reseller copies, supplier orders, connected-marketplace ledgers, and payment
-- references. Standard retail shops, retail products, customer orders, profiles,
-- rides, and fulfilment records are retained.

begin;

drop view if exists public.shop_rating_summary cascade;
drop view if exists public.shop_storefront cascade;
drop view if exists public.shop_owner_details cascade;
drop view if exists public.product_storefront cascade;
drop view if exists public.product_catalog_prices cascade;
drop view if exists public.stage_d_retail_listings cascade;
drop view if exists public.market_offer_availability cascade;

do $$
declare routine record;
begin
  for routine in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='public' and p.proname like 'market\_%' escape '\')
       or (n.nspname='doorstep_private' and p.proname in
         ('market_purchase_access','retail_buyer_access','require_approved_market_purchase_shops'))
  loop
    execute format('drop function if exists %s cascade',routine.signature);
  end loop;
end $$;

drop table if exists public.market_paychangu_txs cascade;
drop table if exists public.market_return_allocations cascade;
drop table if exists public.market_sale_returns cascade;
drop table if exists public.market_journal_entries cascade;
drop table if exists public.market_money_events cascade;
drop table if exists public.market_lot_allocations cascade;
drop table if exists public.market_sale_lines cascade;
drop table if exists public.market_sales cascade;
drop table if exists public.market_lots cascade;
drop table if exists public.market_receipts cascade;
drop table if exists public.market_shipments cascade;
drop table if exists public.market_purchases cascade;
drop table if exists public.market_movements cascade;
drop table if exists public.market_balances cascade;
drop table if exists public.market_shop_terms cascade;
drop table if exists public.market_listings cascade;
drop table if exists public.market_offer_tiers cascade;
drop table if exists public.market_offers cascade;
drop table if exists public.market_skus cascade;

drop table if exists public.product_price_tiers cascade;
drop function if exists public.product_price_tier(uuid,bigint,integer) cascade;
drop function if exists public.create_resale_listing(uuid,uuid,bigint,integer,public.resale_fulfillment_mode,boolean,jsonb,jsonb) cascade;
drop function if exists public.publish_resale_listing(uuid) cascade;
drop function if exists public.respond_to_supplier_order(uuid,boolean) cascade;
drop trigger if exists pause_resales_on_revoke on public.products;
drop function if exists public.pause_resales_on_revoke() cascade;
drop function if exists public.place_order(uuid,jsonb,public.payment_method,uuid) cascade;
drop function if exists public.advance_order(uuid,public.order_stage) cascade;

-- Remove payment and delivery records attached to supplier or wholesale-shop orders.
do $$
begin
  if exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='shops' and column_name='shop_type') then
    if exists(
      select 1 from storage.objects o
      join public.product_photos ph on o.bucket_id='product-photos'
        and position('/product-photos/'||o.name in ph.url)>0
      join public.products p on p.id=ph.product_id
      where p.source_product_id is not null
         or p.shop_id in (select id from public.shops where shop_type='wholesale')
    ) or exists(
      select 1 from storage.objects o
      join public.shops s on s.shop_type='wholesale' and o.bucket_id='shop-media'
        and (position('/shop-media/'||o.name in coalesce(s.logo_url,''))>0
          or position('/shop-media/'||o.name in coalesce(s.cover_url,''))>0)
    ) then
      raise exception 'Remove linked wholesale media through the Supabase Storage API before applying this migration';
    end if;

    delete from public.payments p
    where p.shop_id in (select id from public.shops where shop_type='wholesale')
       or p.order_id in (
         select o.id from public.orders o
         where o.order_kind='supplier'
            or o.shop_id in (select id from public.shops where shop_type='wholesale')
       );

    delete from public.shipment_events e
    where e.shipment_id in (
      select sh.id from public.shipments sh
      join public.orders o on o.id=sh.order_id
      where o.order_kind='supplier'
         or o.shop_id in (select id from public.shops where shop_type='wholesale')
    );
    delete from public.shipments sh
    where sh.order_id in (
      select o.id from public.orders o
      where o.order_kind='supplier'
         or o.shop_id in (select id from public.shops where shop_type='wholesale')
    );
    delete from public.orders o
    where o.order_kind='supplier'
       or o.shop_id in (select id from public.shops where shop_type='wholesale');
    delete from public.cart_items where market_listing_id is not null;

    -- Remove reviews and owned media only for products/shops being deleted.
    delete from public.product_reviews r
    where r.product_id in (
      select p.id from public.products p
      where p.source_product_id is not null
         or p.shop_id in (select id from public.shops where shop_type='wholesale')
    );
    delete from public.products p
    where p.source_product_id is not null
       or p.shop_id in (select id from public.shops where shop_type='wholesale');
    delete from public.shops where shop_type='wholesale';
  end if;
end $$;

drop index if exists public.product_variants_source_unique;
alter table public.product_variants drop column if exists source_variant_id;
alter table public.products
  drop column if exists min_order_qty,
  drop column if exists allow_resale,
  drop column if exists min_resale_price_mwk,
  drop column if exists show_supplier,
  drop column if exists source_product_id,
  drop column if exists source_shop_id,
  drop column if exists resale_fulfillment,
  drop column if exists resale_paused;
alter table public.order_items drop column if exists resale_order_item_id;
alter table public.orders
  drop column if exists order_kind,
  drop column if exists parent_order_id,
  drop column if exists supplier_acceptance;
alter table public.cart_items drop column if exists market_listing_id;
drop index if exists public.cart_items_legacy_line_unique;
drop index if exists public.cart_items_market_line_unique;
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.cart_items'::regclass
    and conname='cart_items_user_id_product_id_variant_id_key') then
    alter table public.cart_items
      add constraint cart_items_user_id_product_id_variant_id_key
      unique nulls not distinct (user_id,product_id,variant_id);
  end if;
end $$;

drop trigger if exists sync_shop_public_directory on public.shops;
alter table public.shops
  drop column if exists shop_type,
  drop column if exists sourcing_note;
drop type if exists public.resale_fulfillment_mode;

alter table doorstep_private.shop_public_directory
  drop column if exists shop_type,
  drop column if exists sourcing_note;

create or replace function doorstep_private.sync_shop_public_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    delete from doorstep_private.shop_public_directory where id=old.id;
    return old;
  end if;
  if new.status='published' and new.approval_status='approved' then
    insert into doorstep_private.shop_public_directory(
      id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,published_at,created_at
    ) values (
      new.id,new.name,new.slug,new.story,new.tagline,new.logo_url,new.cover_url,new.location,
      case when new.show_phone then new.phone end,
      case when new.show_whatsapp then new.whatsapp end,
      case when new.show_email then new.email end,
      new.published_at,new.created_at
    )
    on conflict(id) do update set
      name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
      logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
      phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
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
    name,slug,story,tagline,logo_url,cover_url,location,status,
    phone,whatsapp,email,show_phone,show_whatsapp,show_email,published_at,approval_status
  on public.shops for each row execute function doorstep_private.sync_shop_public_directory();

insert into doorstep_private.shop_public_directory(
  id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,published_at,created_at
)
select id,name,slug,story,tagline,logo_url,cover_url,location,
  case when show_phone then phone end,
  case when show_whatsapp then whatsapp end,
  case when show_email then email end,
  published_at,created_at
from public.shops where status='published' and approval_status='approved'
on conflict(id) do update set
  name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
  logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
  phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
  published_at=excluded.published_at,created_at=excluded.created_at;

create view public.shop_storefront with (security_invoker=true,security_barrier=true) as
select id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,published_at,created_at
from doorstep_private.shop_public_directory;
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

create view public.shop_owner_details with (security_barrier=true) as
select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,s.location,
  s.status,s.approval_status,s.phone,s.whatsapp,s.email,s.show_phone,s.show_whatsapp,s.show_email,
  s.reviewed_at,s.reviewed_by,s.published_at,s.created_at
from public.shops s
where s.owner_id=(select auth.uid()) or (select doorstep_private.is_admin());
revoke all on public.shop_owner_details from public,anon,authenticated;
grant select on public.shop_owner_details to authenticated;

create view public.shop_rating_summary with (security_invoker=true,security_barrier=true) as
select p.shop_id,round(avg(r.rating)::numeric,1) as average_rating,count(*)::bigint as review_count
from public.product_reviews r
join public.products p on p.id=r.product_id
join public.shop_storefront s on s.id=p.shop_id
where not r.is_hidden and p.status='active'
group by p.shop_id;
revoke all on public.shop_rating_summary from public,anon,authenticated;
grant select on public.shop_rating_summary to anon,authenticated;

create view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
  p.created_at,p.updated_at,p.unit
from public.products p
join public.shops s on s.id=p.shop_id
where (p.status='active' and s.status='published' and s.approval_status='approved')
   or s.owner_id=auth.uid();
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

create view public.product_catalog_prices with (security_invoker=true) as
with base as (
  select p.id as product_id,p.shop_id,null::uuid as variant_id,p.price_mwk as base_price_mwk
  from public.products p where p.status='active'
  union all
  select p.id,p.shop_id,v.id,v.price_mwk
  from public.products p join public.product_variants v on v.product_id=p.id
  where p.status='active'
)
select b.product_id,b.variant_id,b.base_price_mwk,
  greatest(1,round(b.base_price_mwk*(100-coalesce(d.discount,0))/100.0)::bigint) as price_mwk
from base b
left join lateral (
  select max(x.discount_pct) as discount from public.promotions x
  where x.shop_id=b.shop_id and (x.product_id is null or x.product_id=b.product_id)
    and x.is_active and x.starts_at<=now() and x.ends_at>now()
) d on true;
revoke all on public.product_catalog_prices from public,anon,authenticated;
grant select on public.product_catalog_prices to anon,authenticated;

create function public.place_order(p_shop uuid,p_address jsonb,p_method public.payment_method,p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid:=(select auth.uid());
  r record;
  p public.products%rowtype;
  cart_ids uuid[];
  prices jsonb:='{}';
  v public.product_variants%rowtype;
  total bigint:=0;
  price bigint;
  label text;
  oid uuid;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_key is null or p_address is null or jsonb_typeof(p_address)<>'object'
    or coalesce(length(trim(p_address->>'address')),0)<3 or p_method is null then
    raise exception 'Checkout key, address and payment method required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text||':'||p_key::text,0));
  select id into oid from public.orders where buyer_id=u and checkout_key=p_key;
  if found then return oid; end if;
  if not exists(
    select 1 from public.cart_items c join public.products x on x.id=c.product_id
    where c.user_id=u and x.shop_id=p_shop
  ) then raise exception 'Cart is empty for this shop'; end if;
  perform 1 from public.cart_items where user_id=u order by id for update;
  select array_agg(c.id) into cart_ids from public.cart_items c
    join public.products x on x.id=c.product_id where c.user_id=u and x.shop_id=p_shop;
  for r in
    select c.* from public.cart_items c where c.id=any(cart_ids)
    order by c.product_id,c.variant_id nulls first
  loop
    select * into strict p from public.products where id=r.product_id for update;
    if p.status<>'active' then raise exception 'Product unavailable'; end if;
    if r.variant_id is null then
      if exists(select 1 from public.product_variants where product_id=p.id) then
        raise exception 'Select a variant';
      end if;
      if p.stock<r.qty then raise exception 'Insufficient stock'; end if;
      price:=p.price_mwk;
    else
      select * into strict v from public.product_variants
        where id=r.variant_id and product_id=p.id for update;
      if v.stock<r.qty then raise exception 'Insufficient variant stock'; end if;
      price:=v.price_mwk;
    end if;
    price:=doorstep_private.discounted_price(p.id,price);
    prices:=jsonb_set(prices,array[r.id::text],to_jsonb(price));
    total:=total+price*r.qty;
  end loop;
  if total<=0 then raise exception 'Cart changed during checkout'; end if;
  insert into public.orders(buyer_id,shop_id,subtotal_mwk,payment_method,address,checkout_key)
  values(u,p_shop,total,p_method,p_address,p_key) returning id into oid;
  for r in
    select c.* from public.cart_items c where c.id=any(cart_ids)
    order by c.product_id,c.variant_id nulls first
  loop
    select * into strict p from public.products where id=r.product_id;
    price:=(prices->>r.id::text)::bigint;
    if r.variant_id is null then
      label:=null;
      update public.products set stock=stock-r.qty where id=p.id;
    else
      select product_variants.label into strict label
        from public.product_variants where id=r.variant_id;
      update public.product_variants set stock=stock-r.qty where id=r.variant_id;
    end if;
    insert into public.order_items(order_id,product_id,variant_id,product_title,variant_label,qty,unit_price_mwk)
    values(oid,p.id,r.variant_id,p.title,label,r.qty,price);
    delete from public.cart_items where id=r.id;
  end loop;
  insert into public.notifications(user_id,title,body,data)
  select owner_id,'New order','A new order was placed.',jsonb_build_object('order_id',oid)
  from public.shops where id=p_shop;
  return oid;
end $$;
revoke all on function public.place_order(uuid,jsonb,public.payment_method,uuid) from public,anon;
grant execute on function public.place_order(uuid,jsonb,public.payment_method,uuid) to authenticated;

create function public.advance_order(p_order uuid,p_stage public.order_stage)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; u uuid:=(select auth.uid());
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into strict o from public.orders where id=p_order for update;
  if not (
    (o.status='ordered' and p_stage='packed' and doorstep_private.shop_team(o.shop_id))
    or (o.status='with_courier' and p_stage='arrived' and doorstep_private.shop_team(o.shop_id))
    or (o.status='arrived' and p_stage='received' and o.buyer_id=u)
  ) then raise exception 'Order transition not permitted'; end if;
  update public.orders set status=p_stage where id=p_order;
end $$;
revoke all on function public.advance_order(uuid,public.order_stage) from public,anon;
grant execute on function public.advance_order(uuid,public.order_stage) to authenticated;

drop policy if exists doorstep_products_read on public.products;
create policy doorstep_products_read on public.products for select to anon,authenticated
using (
  (status='active' and exists(select 1 from doorstep_private.shop_public_directory d where d.id=shop_id))
  or doorstep_private.owns_shop(shop_id)
);
drop policy if exists doorstep_photos_read on public.product_photos;
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
using (
  exists(select 1 from public.products p join doorstep_private.shop_public_directory d on d.id=p.shop_id
    where p.id=product_id and p.status='active')
  or doorstep_private.owns_product(product_id)
);
drop policy if exists doorstep_variants_read on public.product_variants;
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
using (
  exists(select 1 from public.products p join doorstep_private.shop_public_directory d on d.id=p.shop_id
    where p.id=product_id and p.status='active')
  or doorstep_private.owns_product(product_id)
);

revoke all on public.shops from public,anon,authenticated;
grant select(id) on public.shops to authenticated;
grant insert(owner_id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email) on public.shops to authenticated;
grant update(name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email) on public.shops to authenticated;
grant delete on public.shops to authenticated;

revoke all on public.products from public,anon,authenticated;
grant select(id,shop_id,category_id,title,description,price_mwk,stock,status,created_at,updated_at,unit)
  on public.products to anon,authenticated;
grant insert(shop_id,category_id,title,description,price_mwk,stock,status,unit)
  on public.products to authenticated;
grant update(category_id,title,description,price_mwk,stock,status,unit)
  on public.products to authenticated;

commit;
