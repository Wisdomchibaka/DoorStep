-- Stage D: use one public.products row as the Product identity and keep
-- wholesale offers, retail listings, and shop-owned stock separate.

alter table public.market_skus
  add column if not exists product_id uuid references public.products(id) on delete set null;

update public.market_skus s
set product_id = coalesce(
  (select o.product_id from public.market_offers o where o.sku_id=s.id order by o.id limit 1),
  (select l.product_id from public.market_listings l where l.sku_id=s.id order by l.product_id limit 1)
)
where s.product_id is null;

alter table public.market_offers
  drop constraint if exists market_offers_product_id_key;

update public.market_offers o
set product_id=s.product_id
from public.market_skus s
where s.id=o.sku_id and s.product_id is not null and o.product_id<>s.product_id;

alter table public.market_listings
  add column if not exists listing_id uuid,
  add column if not exists retail_price_mwk bigint,
  add column if not exists retail_description text not null default '',
  add column if not exists active boolean not null default true;

update public.market_listings l
set retail_price_mwk=coalesce(l.retail_price_mwk,p.price_mwk),
    retail_description=case when l.retail_description='' then p.description else l.retail_description end
from public.products p
where p.id=l.product_id;

update public.market_listings l
set product_id=s.product_id
from public.market_skus s
where s.id=l.sku_id and s.product_id is not null and l.product_id<>s.product_id;

update public.market_listings
set listing_id=gen_random_uuid()
where listing_id is null;

alter table public.market_listings
  alter column listing_id set default gen_random_uuid(),
  alter column listing_id set not null,
  alter column retail_price_mwk set not null;

alter table public.market_listings
  drop constraint if exists market_listings_pkey;
alter table public.market_listings
  add constraint market_listings_pkey primary key (listing_id);

alter table public.market_balances
  add column if not exists product_id uuid references public.products(id) on delete set null;
alter table public.market_movements
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists actor_id uuid references auth.users(id) on delete set null,
  add column if not exists reason text not null default '';
alter table public.market_lots
  add column if not exists product_id uuid references public.products(id) on delete set null;
alter table public.market_sale_lines
  add column if not exists listing_id uuid references public.market_listings(listing_id) on delete set null;

update public.market_balances b set product_id=s.product_id
from public.market_skus s where s.id=b.sku_id and b.product_id is null;
update public.market_movements m set product_id=s.product_id
from public.market_skus s where s.id=m.sku_id and m.product_id is null;
update public.market_lots l set product_id=s.product_id
from public.market_skus s where s.id=l.sku_id and l.product_id is null;
update public.market_sale_lines l set listing_id=r.listing_id
from public.market_listings r where r.sku_id=l.sku_id and l.listing_id is null;

alter table public.cart_items
  add column if not exists market_listing_id uuid
    references public.market_listings(listing_id) on delete set null;
alter table public.cart_items
  drop constraint if exists cart_items_user_id_product_id_variant_id_key;
create unique index if not exists cart_items_legacy_line_unique
  on public.cart_items(user_id,product_id,coalesce(variant_id,'00000000-0000-0000-0000-000000000000'::uuid))
  where market_listing_id is null;
create unique index if not exists cart_items_market_line_unique
  on public.cart_items(user_id,market_listing_id,coalesce(variant_id,'00000000-0000-0000-0000-000000000000'::uuid))
  where market_listing_id is not null;
grant insert(user_id,product_id,variant_id,qty,market_listing_id) on public.cart_items to authenticated;

create or replace function doorstep_private.retail_buyer_access()
returns boolean language sql stable security definer set search_path='' as $$
  select doorstep_private.is_admin()
      or exists (
        select 1 from public.shops s
        where s.owner_id=(select auth.uid()) and s.shop_type='retail'
      )
$$;
revoke all on function doorstep_private.retail_buyer_access() from public,anon;
grant execute on function doorstep_private.retail_buyer_access() to authenticated;

drop policy if exists market_skus_read on public.market_skus;
create policy market_skus_read on public.market_skus for select to authenticated using (
  doorstep_private.is_admin()
  or doorstep_private.retail_buyer_access()
  or exists(select 1 from public.market_offers o where o.sku_id=market_skus.id and doorstep_private.shop_team(o.shop_id))
  or exists(select 1 from public.market_listings l where l.sku_id=market_skus.id and doorstep_private.shop_team(l.shop_id))
);

drop policy if exists market_offers_read on public.market_offers;
create policy market_offers_read on public.market_offers for select to authenticated using (
  doorstep_private.is_admin()
  or doorstep_private.shop_team(shop_id)
  or (active and doorstep_private.retail_buyer_access()
      and exists(select 1 from public.shops s where s.id=shop_id and s.status='published' and s.shop_type='wholesale'))
);

drop policy if exists market_offer_tiers_read on public.market_offer_tiers;
create policy market_offer_tiers_read on public.market_offer_tiers for select to authenticated using (
  exists(select 1 from public.market_offers o
    where o.id=offer_id and (
      doorstep_private.is_admin() or doorstep_private.shop_team(o.shop_id)
      or (o.active and doorstep_private.retail_buyer_access()
          and exists(select 1 from public.shops s where s.id=o.shop_id and s.status='published' and s.shop_type='wholesale'))
    ))
);

drop policy if exists market_balances_read on public.market_balances;
create policy market_balances_read on public.market_balances for select to authenticated using (
  doorstep_private.is_admin() or doorstep_private.shop_team(shop_id)
);

drop policy if exists market_listings_read on public.market_listings;
create policy market_listings_read on public.market_listings for select to authenticated using (
  doorstep_private.is_admin()
  or doorstep_private.shop_team(shop_id)
  or (active and exists(select 1 from public.shops s where s.id=shop_id and s.status='published' and s.shop_type='retail'))
);

create or replace view public.market_offer_availability with (security_barrier=true) as
select o.id as offer_id,o.shop_id,o.sku_id,s.product_id,
       greatest(0,b.on_hand-b.reserved) as available_units,
       floor(greatest(0,b.on_hand-b.reserved)::numeric/o.units_per_pack)::integer as available_packs
from public.market_offers o
join public.market_skus s on s.id=o.sku_id
join public.market_balances b on b.shop_id=o.shop_id and b.sku_id=o.sku_id
join public.shops supplier on supplier.id=o.shop_id
where o.active and supplier.status='published' and supplier.shop_type='wholesale'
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
join public.shops retail_shop on retail_shop.id=l.shop_id
left join public.market_balances b on b.shop_id=l.shop_id and b.sku_id=l.sku_id
left join lateral (
  select ph.url from public.product_photos ph where ph.product_id=p.id order by ph.sort_order limit 1
) photo on true
where l.active and retail_shop.status='published' and retail_shop.shop_type='retail';
revoke all on public.stage_d_retail_listings from public,anon,authenticated;
grant select on public.stage_d_retail_listings to anon,authenticated;

-- A view owner applies the public/status filter; the view itself exposes no costs or supplier inventory.
alter view public.shop_storefront set (security_invoker=false);
alter view public.product_storefront set (security_invoker=false);

create or replace view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
       p.created_at,p.updated_at,p.unit,p.min_order_qty,p.allow_resale,p.min_resale_price_mwk,
       p.show_supplier,p.resale_fulfillment,p.resale_paused,
       case when p.show_supplier then source_shop.name else null end as supplier_name,
       coalesce((select jsonb_agg(jsonb_build_object('min_qty',t.min_qty,'price_mwk',t.price_mwk) order by t.min_qty)
                 from public.product_price_tiers t where t.product_id=p.id),'[]'::jsonb) as bulk_prices
from public.products p
join public.shops selling_shop on selling_shop.id=p.shop_id
left join public.shops source_shop on source_shop.id=p.source_shop_id
where (p.status='active' and not p.resale_paused and selling_shop.status='published'
       and selling_shop.shop_type='retail')
   or selling_shop.owner_id=auth.uid();
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

drop policy if exists doorstep_products_read on public.products;
create policy doorstep_products_read on public.products for select to anon,authenticated
using ((status='active' and exists(select 1 from public.shops s where s.id=shop_id and s.status='published' and s.shop_type='retail'))
  or exists(select 1 from public.shops s where s.id=shop_id and s.owner_id=(select auth.uid())));

drop policy if exists doorstep_photos_read on public.product_photos;
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
using (
  exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
    where p.id=product_id and p.status='active' and s.status='published' and s.shop_type='retail')
  or exists(select 1 from public.market_listings l join public.shops s on s.id=l.shop_id
    where l.product_id=product_id and l.active and s.status='published' and s.shop_type='retail')
  or doorstep_private.owns_product(product_id)
);

drop policy if exists doorstep_variants_read on public.product_variants;
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
using (
  exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
    where p.id=product_id and p.status='active' and s.status='published' and s.shop_type='retail')
  or exists(select 1 from public.market_listings l join public.shops s on s.id=l.shop_id
    where l.product_id=product_id and l.active and s.status='published' and s.shop_type='retail')
  or doorstep_private.owns_product(product_id)
);

drop policy if exists product_price_tiers_read on public.product_price_tiers;
create policy product_price_tiers_read on public.product_price_tiers for select to anon,authenticated
using (
  exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
    where p.id=product_id and p.status='active' and s.status='published' and s.shop_type='retail')
  or doorstep_private.owns_product(product_id)
  or doorstep_private.is_admin()
);

create or replace function public.market_change_stock(
  p_shop uuid,p_sku uuid,p_hand integer,p_reserved integer,
  p_kind text,p_reference uuid,p_key text
) returns void language plpgsql security definer set search_path='' as $$
declare v_product uuid; previous public.market_movements%rowtype;
begin
  select product_id into strict v_product from public.market_skus where id=p_sku;
  select * into previous from public.market_movements where operation_key=p_key;
  if found then
    if previous.shop_id=p_shop and previous.sku_id=p_sku
       and previous.on_hand_delta=p_hand and previous.reserved_delta=p_reserved
       and previous.kind=p_kind and previous.reference_id=p_reference then return; end if;
    raise exception 'Stock movement key was reused with different values';
  end if;
  insert into public.market_balances(shop_id,sku_id,product_id) values(p_shop,p_sku,v_product)
    on conflict(shop_id,sku_id) do nothing;
  update public.market_balances
     set on_hand=on_hand+p_hand,reserved=reserved+p_reserved,product_id=v_product
   where shop_id=p_shop and sku_id=p_sku
     and on_hand::bigint+p_hand between 0 and 1000000000
     and reserved::bigint+p_reserved between 0 and on_hand::bigint+p_hand;
  if not found then raise exception 'Insufficient available stock or invalid stock movement'; end if;
  insert into public.market_movements(shop_id,sku_id,product_id,on_hand_delta,reserved_delta,kind,reason,
    reference_id,operation_key,actor_id)
  values(p_shop,p_sku,v_product,p_hand,p_reserved,p_kind,p_kind,p_reference,p_key,(select auth.uid()));
end $$;
revoke all on function public.market_change_stock(uuid,uuid,integer,integer,text,uuid,text) from public,anon,authenticated;
grant execute on function public.market_change_stock(uuid,uuid,integer,integer,text,uuid,text) to service_role;

create or replace function public.market_add_listing(p_shop uuid,p_sku uuid,p_price bigint)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.market_skus%rowtype; b public.market_balances%rowtype; v_id uuid; v_available integer;
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_shop)) then raise exception 'Not permitted'; end if;
  if p_price<1 then raise exception 'Retail price must be positive'; end if;
  if not exists(select 1 from public.shops where id=p_shop and shop_type='retail' and status='published') then
    raise exception 'Choose a published retail shop';
  end if;
  select * into strict s from public.market_skus where id=p_sku;
  if s.product_id is null then raise exception 'Canonical Product is unavailable'; end if;
  select * into strict b from public.market_balances where shop_id=p_shop and sku_id=p_sku for update;
  v_available:=b.on_hand-b.reserved;
  if v_available<1 or not exists(select 1 from public.market_lots where shop_id=p_shop and sku_id=p_sku and remaining_units>0) then
    raise exception 'Receive stock before adding a retail listing';
  end if;
  select listing_id into v_id from public.market_listings where shop_id=p_shop and sku_id=p_sku for update;
  if found then
    update public.market_listings set product_id=s.product_id,retail_price_mwk=p_price,
      retail_description=coalesce(nullif(retail_description,''),s.description),active=true
      where listing_id=v_id;
    return v_id;
  end if;
  insert into public.market_listings(listing_id,product_id,shop_id,sku_id,retail_price_mwk,retail_description,active)
  values(gen_random_uuid(),s.product_id,p_shop,p_sku,p_price,s.description,true)
  returning listing_id into v_id;
  return v_id;
end $$;
revoke all on function public.market_add_listing(uuid,uuid,bigint) from public,anon;
grant execute on function public.market_add_listing(uuid,uuid,bigint) to authenticated,service_role;

create or replace function public.market_set_retail_price(p_product uuid,p_price bigint)
returns void language plpgsql security definer set search_path='' as $$
declare v_shop uuid;
begin
  select shop_id into strict v_shop from public.market_listings where listing_id=p_product;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(v_shop)) then raise exception 'Not permitted'; end if;
  if p_price<1 then raise exception 'Retail price must be positive'; end if;
  update public.market_listings set retail_price_mwk=p_price where listing_id=p_product;
end $$;
revoke all on function public.market_set_retail_price(uuid,bigint) from public,anon;
grant execute on function public.market_set_retail_price(uuid,bigint) to authenticated,service_role;

create or replace function public.market_update_offer(
  p_offer uuid,p_price bigint,p_min integer,p_tiers jsonb,p_active boolean,p_delivery bigint default 0
) returns void language plpgsql security definer set search_path='' as $$
declare o public.market_offers%rowtype; t jsonb;
begin
  select * into strict o from public.market_offers where id=p_offer for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(o.shop_id)) then raise exception 'Not permitted'; end if;
  if p_price<1 or p_min<1 or p_delivery<0 or jsonb_typeof(p_tiers)<>'array' then raise exception 'Invalid offer terms'; end if;
  update public.market_offers set price_mwk=p_price,min_packs=p_min,active=p_active,delivery_fee_mwk=p_delivery where id=p_offer;
  delete from public.market_offer_tiers where offer_id=p_offer;
  for t in select value from jsonb_array_elements(p_tiers) loop
    insert into public.market_offer_tiers(offer_id,min_packs,price_mwk)
      values(p_offer,(t->>'min_packs')::integer,(t->>'price_mwk')::bigint);
  end loop;
end $$;
revoke all on function public.market_update_offer(uuid,bigint,integer,jsonb,boolean,bigint) from public,anon;
grant execute on function public.market_update_offer(uuid,bigint,integer,jsonb,boolean,bigint) to authenticated,service_role;

create or replace function public.market_create_offer(
  p_shop uuid,p_sku uuid,p_title text,p_base_unit text,p_description text,p_photo text,
  p_pack_unit text,p_units integer,p_min integer,p_price bigint,p_opening_packs integer,
  p_tiers jsonb,p_key uuid,p_delivery bigint default 0,p_photos text[] default '{}'
) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.market_skus%rowtype; v_product uuid; v_offer uuid; v_tier jsonb; v_units bigint; v_photo text; v_index integer:=0;
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_shop)) then raise exception 'Not permitted'; end if;
  if not exists(select 1 from public.shops where id=p_shop and shop_type='wholesale') then
    raise exception 'Wholesale offers require a wholesale shop';
  end if;
  select id into v_offer from public.market_offers where id=p_key;
  if found then return v_offer; end if;
  if p_units not between 1 and 1000000 or p_min not between 1 and 1000000
     or p_price<=0 or p_opening_packs<0 or p_delivery<0 or jsonb_typeof(p_tiers)<>'array' then
    raise exception 'Invalid wholesale offer';
  end if;
  v_units:=p_units::bigint*p_opening_packs;
  if v_units>1000000000 or cardinality(coalesce(p_photos,'{}'))>8 then raise exception 'Invalid offer inventory or photos'; end if;
  if p_sku is null then
    insert into public.market_skus(title,base_unit,description,photo_url,photo_urls)
      values(p_title,p_base_unit,coalesce(p_description,''),p_photo,coalesce(p_photos,'{}')) returning id into p_sku;
  end if;
  select * into strict s from public.market_skus where id=p_sku for update;
  v_product:=s.product_id;
  if v_product is null then
    insert into public.products(shop_id,title,description,price_mwk,stock,status,unit)
      values(p_shop,p_title,coalesce(p_description,''),p_price,0,'draft',coalesce(nullif(p_base_unit,''),'item'))
      returning id into v_product;
    update public.market_skus set product_id=v_product where id=p_sku;
    foreach v_photo in array coalesce(p_photos,'{}') loop
      insert into public.product_photos(product_id,url,sort_order) values(v_product,v_photo,v_index);
      v_index:=v_index+1;
    end loop;
    if v_index=0 and p_photo is not null and p_photo<>'' then
      insert into public.product_photos(product_id,url,sort_order) values(v_product,p_photo,0);
    end if;
  end if;
  insert into public.market_offers(id,product_id,shop_id,sku_id,pack_unit,units_per_pack,min_packs,price_mwk,delivery_fee_mwk)
    values(p_key,v_product,p_shop,p_sku,p_pack_unit,p_units,p_min,p_price,p_delivery)
    returning id into v_offer;
  for v_tier in select value from jsonb_array_elements(p_tiers) loop
    insert into public.market_offer_tiers(offer_id,min_packs,price_mwk)
      values(v_offer,(v_tier->>'min_packs')::integer,(v_tier->>'price_mwk')::bigint);
  end loop;
  if v_units>0 then
    perform public.market_change_stock(p_shop,p_sku,v_units::integer,0,'opening',v_offer,v_offer::text||':opening');
  end if;
  return v_offer;
end $$;
revoke all on function public.market_create_offer(uuid,uuid,text,text,text,text,text,integer,integer,bigint,integer,jsonb,uuid,bigint,text[]) from public,anon;
grant execute on function public.market_create_offer(uuid,uuid,text,text,text,text,text,integer,integer,bigint,integer,jsonb,uuid,bigint,text[]) to authenticated,service_role;

create or replace function public.market_check_stock_projection()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.market_listings where product_id=new.id)
     and new.stock is distinct from old.stock then
    raise exception 'Managed retail stock is owned by the listing shop and must change through stock movements';
  end if;
  return new;
end $$;

create or replace function public.market_place_sale(
  p_shop uuid,p_buyer uuid,p_address jsonb,p_key uuid,p_expected_total bigint
) returns uuid language plpgsql security definer set search_path='' as $$
declare r record; v_total bigint:=0; v_fee bigint; v_order uuid; v_item uuid; v_count integer:=0;
  v_cart_ids uuid[]:='{}'; v_prices jsonb:='{}'; v_price bigint;
begin
  if not (doorstep_private.is_service_or_admin() or p_buyer=(select auth.uid())) then raise exception 'Not permitted'; end if;
  select id into v_order from public.orders where buyer_id=p_buyer and checkout_key=p_key;
  if found then
    if exists(select 1 from public.market_sales where order_id=v_order) then return v_order; end if;
    raise exception 'Checkout key already used';
  end if;
  for r in
    select c.id,c.qty,p.id as product_id,p.title,l.listing_id,l.sku_id,l.retail_price_mwk,c.variant_id
    from public.cart_items c
    join public.market_listings l on l.listing_id=c.market_listing_id and l.shop_id=p_shop
    join public.products p on p.id=l.product_id
    where c.user_id=p_buyer
    order by l.product_id,l.listing_id,c.id
    for update of c,l
  loop
    if r.variant_id is not null then raise exception 'Marketplace variant stock is not available yet'; end if;
    if not exists(select 1 from public.market_listings l join public.shops s on s.id=l.shop_id
      where l.listing_id=r.listing_id and l.active and s.status='published' and s.shop_type='retail') then
      raise exception 'Retail listing is unavailable';
    end if;
    v_price:=public.market_retail_unit_price(r.product_id,p_shop,r.retail_price_mwk);
    v_total:=v_total+v_price*r.qty; v_count:=v_count+1;
    v_cart_ids:=array_append(v_cart_ids,r.id);
    v_prices:=v_prices||jsonb_build_object(r.id::text,v_price);
  end loop;
  if v_count=0 then raise exception 'Bag is empty'; end if;
  select coalesce((select retail_delivery_fee_mwk from public.market_shop_terms where shop_id=p_shop),0) into v_fee;
  v_total:=v_total+v_fee;
  if v_total is distinct from p_expected_total then raise exception 'Retail price changed; review the bag'; end if;
  insert into public.orders(buyer_id,shop_id,subtotal_mwk,delivery_fee_mwk,payment_method,address,checkout_key)
    values(p_buyer,p_shop,v_total-v_fee,v_fee,'pay_on_delivery',p_address,p_key) returning id into v_order;
  insert into public.market_sales(order_id,shop_id) values(v_order,p_shop);
  for r in
    select c.id,c.qty,p.id as product_id,p.title,l.listing_id,l.sku_id
    from public.cart_items c
    join public.market_listings l on l.listing_id=c.market_listing_id and l.shop_id=p_shop
    join public.products p on p.id=l.product_id
    where c.id=any(v_cart_ids)
    order by l.product_id,l.listing_id,c.id
  loop
    insert into public.order_items(order_id,product_id,product_title,qty,unit_price_mwk)
      values(v_order,r.product_id,r.title,r.qty,(v_prices->>r.id::text)::bigint) returning id into v_item;
    insert into public.market_sale_lines(order_item_id,order_id,sku_id,units,listing_id)
      values(v_item,v_order,r.sku_id,r.qty,r.listing_id);
    perform public.market_change_stock(p_shop,r.sku_id,0,r.qty,'reserve_sale',v_item,v_item::text||':reserve');
    delete from public.cart_items where id=r.id;
  end loop;
  return v_order;
end $$;
revoke all on function public.market_place_sale(uuid,uuid,jsonb,uuid,bigint) from public,anon;
grant execute on function public.market_place_sale(uuid,uuid,jsonb,uuid,bigint) to authenticated,service_role;

create or replace function public.market_make_movement_immutable()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'Stock and financial history is append-only';
end $$;
drop trigger if exists market_movements_immutable on public.market_movements;
create trigger market_movements_immutable before update or delete on public.market_movements
  for each row execute function public.market_make_movement_immutable();
drop trigger if exists market_money_events_immutable on public.market_money_events;
create trigger market_money_events_immutable before update or delete on public.market_money_events
  for each row execute function public.market_make_movement_immutable();
drop trigger if exists market_journal_entries_immutable on public.market_journal_entries;
create trigger market_journal_entries_immutable before update or delete on public.market_journal_entries
  for each row execute function public.market_make_movement_immutable();
revoke update,delete,truncate on public.market_movements,public.market_money_events,public.market_journal_entries from authenticated,service_role;
