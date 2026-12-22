-- Stage D: wholesale catalog pricing, approved reselling and linked supplier orders.
alter table public.cart_items drop constraint if exists cart_items_qty_check;
alter table public.cart_items add constraint cart_items_qty_check check(qty between 1 and 1000000000);
do $$ begin
 if not exists (select 1 from pg_type where typname='resale_fulfillment_mode' and typnamespace='public'::regnamespace) then
  create type public.resale_fulfillment_mode as enum ('hold_stock','order_on_request');
 end if;
end $$;

alter table public.products
 add column if not exists unit text not null default 'item' check (char_length(btrim(unit)) between 1 and 40),
 add column if not exists min_order_qty integer not null default 1 check (min_order_qty between 1 and 1000000000),
 add column if not exists allow_resale boolean not null default false,
 add column if not exists min_resale_price_mwk bigint check (min_resale_price_mwk is null or min_resale_price_mwk > 0),
 add column if not exists show_supplier boolean not null default false,
 add column if not exists source_product_id uuid,
 add column if not exists source_shop_id uuid,
 add column if not exists resale_fulfillment public.resale_fulfillment_mode not null default 'hold_stock',
 add column if not exists resale_paused boolean not null default false;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.products'::regclass and conname='products_source_pair') then
  alter table public.products add constraint products_source_pair check ((source_product_id is null)=(source_shop_id is null)); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.products'::regclass and conname='products_not_own_source') then
  alter table public.products add constraint products_not_own_source check (source_product_id is null or source_product_id<>id); end if;
 if not exists(select 1 from pg_constraint where conrelid='public.products'::regclass and conname='products_source_fk') then
  alter table public.products add constraint products_source_fk foreign key (source_product_id,source_shop_id)
   references public.products(id,shop_id) on delete set null; end if;
end $$;

alter table public.product_variants
 add column if not exists source_variant_id uuid references public.product_variants(id) on delete set null;
create unique index if not exists product_variants_source_unique
 on public.product_variants(product_id,source_variant_id) where source_variant_id is not null;

create table if not exists public.product_price_tiers (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.products(id) on delete cascade,
 min_qty integer not null check (min_qty between 2 and 1000000000),
 price_mwk bigint not null check (price_mwk > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(product_id,min_qty)
);
create index if not exists product_price_tiers_lookup_idx on public.product_price_tiers(product_id,min_qty desc);
alter table public.product_price_tiers enable row level security;
drop policy if exists product_price_tiers_read on public.product_price_tiers;
create policy product_price_tiers_read on public.product_price_tiers for select to anon,authenticated
 using(exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
  where p.id=product_id and p.status='active' and not p.resale_paused and s.status='published')
  or doorstep_private.owns_product(product_id));
grant select on public.product_price_tiers to anon,authenticated;
grant insert(product_id,min_qty,price_mwk),update(min_qty,price_mwk),delete on public.product_price_tiers to authenticated;
drop policy if exists product_price_tiers_owner on public.product_price_tiers;
create policy product_price_tiers_owner on public.product_price_tiers for all to authenticated
 using(doorstep_private.owns_product(product_id)) with check(doorstep_private.owns_product(product_id));

alter table public.orders
 add column if not exists order_kind text not null default 'customer' check(order_kind in ('customer','supplier')),
 add column if not exists parent_order_id uuid references public.orders(id) on delete cascade,
 add column if not exists supplier_acceptance text not null default 'none'
  check(supplier_acceptance in ('none','pending','accepted','rejected','cancelled'));
create unique index if not exists supplier_orders_parent_shop_unique
 on public.orders(parent_order_id,shop_id) where order_kind='supplier' and parent_order_id is not null;
create index if not exists orders_parent_order_idx on public.orders(parent_order_id) where parent_order_id is not null;
alter table public.order_items add column if not exists resale_order_item_id uuid
 references public.order_items(id) on delete set null;
create unique index if not exists supplier_order_items_resale_item_unique
 on public.order_items(resale_order_item_id) where resale_order_item_id is not null;

-- Source IDs are server-only. The storefront exposes a supplier name only when the reseller opted in.
revoke select on public.products from anon,authenticated;
grant select(id,shop_id,category_id,title,description,price_mwk,stock,status,created_at,updated_at,
 unit,min_order_qty,allow_resale,min_resale_price_mwk,show_supplier,resale_fulfillment,resale_paused)
 on public.products to anon,authenticated;
grant insert(shop_id,category_id,title,description,price_mwk,stock,status,unit,min_order_qty,
 allow_resale,min_resale_price_mwk,show_supplier) on public.products to authenticated;
grant update(category_id,title,description,price_mwk,stock,status,unit,min_order_qty,
 allow_resale,min_resale_price_mwk,show_supplier) on public.products to authenticated;

revoke select on public.product_variants from anon,authenticated;
grant select(id,product_id,label,price_mwk,stock,created_at,updated_at) on public.product_variants to anon,authenticated;
grant insert(product_id,label,price_mwk,stock),update(label,price_mwk,stock),delete on public.product_variants to authenticated;

drop policy if exists doorstep_products_read on public.products;
create policy doorstep_products_read on public.products for select to anon,authenticated
 using((status='active' and not resale_paused and exists(select 1 from public.shops s where s.id=shop_id and s.status='published'))
  or exists(select 1 from public.shops s where s.id=shop_id and s.owner_id=(select auth.uid())));
drop policy if exists doorstep_photos_read on public.product_photos;
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
 using(exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
  where p.id=product_id and p.status='active' and not p.resale_paused and s.status='published'));
drop policy if exists doorstep_variants_read on public.product_variants;
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
 using(exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
  where p.id=product_id and p.status='active' and not p.resale_paused and s.status='published'));

create or replace view public.product_storefront with (security_barrier=true) as
 select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
  p.created_at,p.updated_at,p.unit,p.min_order_qty,p.allow_resale,p.min_resale_price_mwk,
  p.show_supplier,p.resale_fulfillment,p.resale_paused,
  case when p.show_supplier then source_shop.name else null end as supplier_name
 from public.products p
 join public.shops selling_shop on selling_shop.id=p.shop_id
 left join public.shops source_shop on source_shop.id=p.source_shop_id
 where (p.status='active' and not p.resale_paused and selling_shop.status='published')
  or selling_shop.owner_id=auth.uid();
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

create or replace function public.product_price_tier(p_product uuid,p_base bigint,p_qty integer)
returns bigint language sql stable security definer set search_path = '' as $$
 select coalesce((select t.price_mwk from public.product_price_tiers t
  where t.product_id=p_product and t.min_qty<=p_qty order by t.min_qty desc limit 1),p_base)
$$;
revoke all on function public.product_price_tier(uuid,bigint,integer) from public,anon;
grant execute on function public.product_price_tier(uuid,bigint,integer) to anon,authenticated,service_role;

create or replace function public.create_resale_listing(
 p_source_product uuid,p_reseller_shop uuid,p_price bigint,p_stock integer,
 p_fulfillment public.resale_fulfillment_mode,p_show_supplier boolean,
 p_tiers jsonb default '[]'::jsonb,p_variants jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); src public.products%rowtype; supplier public.shops%rowtype;
 reseller public.shops%rowtype; category uuid; new_product_id uuid; source_variant public.product_variants%rowtype;
 item record; tier record; variant_count integer; seen_count integer:=0; unit_price bigint;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if p_price is null or p_price<1 or p_price>1000000000 or p_stock is null or p_stock<0 or p_stock>1000000000 then
  raise exception 'Enter a valid resale price and stock quantity'; end if;
 if p_fulfillment is null then raise exception 'Choose a fulfillment method'; end if;
 select * into strict src from public.products where id=p_source_product for update;
 select * into strict supplier from public.shops where id=src.shop_id;
 if src.status<>'active' or src.resale_paused or not src.allow_resale or supplier.status<>'published' or supplier.shop_type<>'wholesale' then
  raise exception 'This wholesale product is not currently available for resale'; end if;
 if src.min_resale_price_mwk is not null and p_price<src.min_resale_price_mwk then
  raise exception 'Set a price at or above the supplier minimum'; end if;
 select * into strict reseller from public.shops where id=p_reseller_shop and owner_id=u for update;
 if reseller.shop_type<>'retail' or reseller.status<>'published' then
  raise exception 'Choose one of your published retail shops'; end if;
 if p_tiers is null or jsonb_typeof(p_tiers)<>'array' or jsonb_array_length(p_tiers)>20
  or p_variants is null or jsonb_typeof(p_variants)<>'array' then raise exception 'Invalid resale options'; end if;
 select count(*) into variant_count from public.product_variants where product_id=src.id;
 if variant_count=0 and jsonb_array_length(p_variants)<>0 then raise exception 'This product has no options'; end if;
 if variant_count>0 and jsonb_array_length(p_variants)<>variant_count then raise exception 'Set a price and stock for every product option'; end if;
 if p_fulfillment='order_on_request' and variant_count=0 and p_stock>src.stock then
  raise exception 'Resale stock cannot exceed the supplier stock'; end if;
 if variant_count=0 and p_stock<1 then raise exception 'Enter stock for the resale listing'; end if;
 if exists(select 1 from public.categories c where c.shop_id=src.shop_id) then
  select rc.id into category from public.categories sc join public.categories rc on rc.shop_id=p_reseller_shop and rc.name=sc.name
   where sc.shop_id=src.shop_id and sc.id=src.category_id limit 1;
  if category is null and src.category_id is not null then
   insert into public.categories(shop_id,name) select p_reseller_shop,name from public.categories where id=src.category_id
   on conflict(shop_id,name) do update set name=excluded.name returning id into category;
  end if;
 end if;
 insert into public.products(shop_id,category_id,title,description,price_mwk,stock,status,unit,min_order_qty,
  allow_resale,show_supplier,source_product_id,source_shop_id,resale_fulfillment)
 values(p_reseller_shop,category,src.title,src.description,p_price,case when variant_count=0 then p_stock else 0 end,
  'draft',src.unit,1,false,p_show_supplier,src.id,src.shop_id,p_fulfillment) returning id into new_product_id;
 insert into public.product_photos(product_id,url,sort_order)
  select new_product_id,photo.url,photo.sort_order from public.product_photos photo
  where photo.product_id=src.id order by photo.sort_order;
 for item in select * from jsonb_to_recordset(p_tiers) as x(min_qty integer,price_mwk bigint) loop
  if item.min_qty is null or item.min_qty<=1 or item.min_qty>1000000000
   or item.price_mwk is null or item.price_mwk<1 or item.price_mwk>1000000000
   or exists(select 1 from public.product_price_tiers t where t.product_id=new_product_id and t.min_qty=item.min_qty) then
   raise exception 'Enter valid bulk price tiers'; end if;
  if src.min_resale_price_mwk is not null and item.price_mwk<src.min_resale_price_mwk then
   raise exception 'Bulk resale prices must meet the supplier minimum'; end if;
  insert into public.product_price_tiers(product_id,min_qty,price_mwk) values(new_product_id,item.min_qty,item.price_mwk);
 end loop;
 for item in select * from jsonb_to_recordset(p_variants) as x(source_variant_id uuid,price_mwk bigint,stock integer) loop
  select * into source_variant from public.product_variants where id=item.source_variant_id and product_id=src.id;
  if not found or item.price_mwk<1 or item.price_mwk>1000000000 or item.stock<0 or item.stock>1000000000 then
   raise exception 'Enter a valid price and stock quantity for each option'; end if;
  if src.min_resale_price_mwk is not null and item.price_mwk<src.min_resale_price_mwk then
   raise exception 'Option prices must meet the supplier minimum'; end if;
  if p_fulfillment='order_on_request' and item.stock>source_variant.stock then raise exception 'Resale stock cannot exceed supplier option stock'; end if;
  insert into public.product_variants(product_id,label,price_mwk,stock,source_variant_id)
   values(new_product_id,source_variant.label,item.price_mwk,item.stock,source_variant.id);
  seen_count:=seen_count+1;
 end loop;
 return new_product_id;
end $$;
revoke all on function public.create_resale_listing(uuid,uuid,bigint,integer,public.resale_fulfillment_mode,boolean,jsonb,jsonb) from public,anon;
grant execute on function public.create_resale_listing(uuid,uuid,bigint,integer,public.resale_fulfillment_mode,boolean,jsonb,jsonb) to authenticated;

create or replace function public.publish_resale_listing(p_product uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.products%rowtype; source public.products%rowtype; s public.shops%rowtype;
begin
 select * into strict p from public.products where id=p_product for update;
 if not doorstep_private.owns_shop(p.shop_id) then raise exception 'Product not owned'; end if;
 if p.source_product_id is null then raise exception 'This is not a resale listing'; end if;
 select * into strict source from public.products where id=p.source_product_id for share;
 select * into strict s from public.shops where id=p.source_shop_id;
 if source.status<>'active' or source.resale_paused or not source.allow_resale or s.status<>'published' or s.shop_type<>'wholesale' then
  raise exception 'The supplier no longer allows this listing to be published'; end if;
 if source.min_resale_price_mwk is not null and
  (p.price_mwk<source.min_resale_price_mwk or exists(select 1 from public.product_variants where product_id=p.id and price_mwk<source.min_resale_price_mwk)) then
  raise exception 'The listing is below the supplier minimum resale price'; end if;
 if p.resale_fulfillment='hold_stock' and not exists(select 1 from public.product_variants where product_id=p.id) and p.stock<p.min_order_qty then
  raise exception 'Add enough reseller stock before publishing'; end if;
 update public.products set status='active',resale_paused=false,updated_at=now() where id=p.id;
end $$;
revoke all on function public.publish_resale_listing(uuid) from public,anon;
grant execute on function public.publish_resale_listing(uuid) to authenticated;

create or replace function public.pause_resales_on_revoke()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if old.allow_resale and not new.allow_resale then
  update public.products set resale_paused=true,updated_at=now()
   where source_product_id=new.id and status='active';
 end if;
 return new;
end $$;
drop trigger if exists pause_resales_on_revoke on public.products;
create trigger pause_resales_on_revoke after update of allow_resale on public.products
 for each row execute function public.pause_resales_on_revoke();

create or replace function doorstep_private.order_access(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.orders x where x.id=o and
 (x.buyer_id=(select auth.uid()) or doorstep_private.shop_team(x.shop_id)
 or doorstep_private.is_admin() or exists(select 1 from public.shipments s
 where s.order_id=x.id and s.assigned_checker_id=(select auth.uid()))))
$$;

create or replace function public.place_order(p_shop uuid,p_address jsonb,p_method public.payment_method,p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); r record; p public.products%rowtype; source public.products%rowtype;
 v public.product_variants%rowtype; sv public.product_variants%rowtype; cart_ids uuid[]; prices jsonb:='{}';
 total bigint:=0; price bigint; source_price bigint; label text; oid uuid; item_id uuid;
 supplier_order uuid; supplier_qty integer; supplier_shop uuid; reseller_owner uuid; pending boolean:=false;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if p_key is null or p_address is null or jsonb_typeof(p_address)<>'object'
 or coalesce(length(trim(p_address->>'address')),0)<3 or p_method is null then
  raise exception 'Checkout key, address and payment method required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||':'||p_key::text,0));
 select id into oid from public.orders where buyer_id=u and checkout_key=p_key;
 if found then return oid; end if;
 perform 1 from public.cart_items where user_id=u order by id for update;
 select array_agg(c.id) into cart_ids from public.cart_items c join public.products x on x.id=c.product_id
  where c.user_id=u and x.shop_id=p_shop;
 if coalesce(cardinality(cart_ids),0)=0 then raise exception 'Cart is empty for this shop'; end if;
 for r in select c.* from public.cart_items c where c.id=any(cart_ids) order by c.product_id,c.variant_id nulls first loop
  select * into strict p from public.products where id=r.product_id for update;
  if p.status<>'active' or p.resale_paused then raise exception 'Product unavailable'; end if;
  if r.qty<p.min_order_qty then raise exception 'Minimum order for % is % %',p.title,p.min_order_qty,p.unit; end if;
  if p.source_product_id is not null then
   select * into strict source from public.products where id=p.source_product_id for update;
   if source.status<>'active' or source.resale_paused or not source.allow_resale or
    not exists(select 1 from public.shops where id=source.shop_id and status='published' and shop_type='wholesale') then
    raise exception 'Supplier permission was withdrawn for %',p.title; end if;
   if source.min_resale_price_mwk is not null and p.price_mwk<source.min_resale_price_mwk then
    raise exception 'This resale listing must be updated to meet the supplier minimum price'; end if;
  end if;
  if r.variant_id is null then
   if exists(select 1 from public.product_variants where product_id=p.id) then raise exception 'Select a product option'; end if;
   price:=public.product_price_tier(p.id,p.price_mwk,r.qty);
  else
   select * into strict v from public.product_variants where id=r.variant_id and product_id=p.id for update;
   price:=public.product_price_tier(p.id,v.price_mwk,r.qty);
  end if;
  price:=doorstep_private.discounted_price(p.id,price);
  if p.source_product_id is not null and source.min_resale_price_mwk is not null and price<source.min_resale_price_mwk then
   raise exception 'The current price for % is below the supplier minimum',p.title; end if;
  supplier_qty:=null; supplier_shop:=null; source_price:=null;
  if p.resale_fulfillment='order_on_request' then
   if p.source_product_id is null then raise exception 'Order on request requires a wholesale supplier'; end if;
   supplier_qty:=greatest(r.qty,source.min_order_qty); supplier_shop:=source.shop_id;
   if r.variant_id is null then
    if source.stock<supplier_qty then raise exception 'The supplier does not have enough stock for %',p.title; end if;
    source_price:=public.product_price_tier(source.id,source.price_mwk,supplier_qty);
    update public.products set stock=stock-supplier_qty where id=source.id;
    if p.stock<r.qty then raise exception 'Resale quantity is no longer available'; end if;
    update public.products set stock=stock-r.qty where id=p.id;
   else
    select * into strict sv from public.product_variants where id=v.source_variant_id and product_id=source.id for update;
    if sv.stock<supplier_qty then raise exception 'The supplier does not have enough stock for this option'; end if;
    source_price:=public.product_price_tier(source.id,sv.price_mwk,supplier_qty);
    update public.product_variants set stock=stock-supplier_qty where id=sv.id;
    if v.stock<r.qty then raise exception 'Resale option is no longer available'; end if;
    update public.product_variants set stock=stock-r.qty where id=v.id;
   end if;
   source_price:=doorstep_private.discounted_price(source.id,source_price);
   if price<source_price then raise exception 'Retail price for % must cover the supplier wholesale price',p.title; end if;
   pending:=true;
  else
   if r.variant_id is null then
    if p.stock<r.qty then raise exception 'Insufficient stock'; end if;
    update public.products set stock=stock-r.qty where id=p.id;
   else
    if v.stock<r.qty then raise exception 'Insufficient option stock'; end if;
    update public.product_variants set stock=stock-r.qty where id=v.id;
   end if;
  end if;
  total:=total+price*r.qty;
  prices:=jsonb_set(prices,array[r.id::text],jsonb_build_object('price',price,'supplier_price',source_price,
   'supplier_qty',supplier_qty,'supplier_shop',supplier_shop,'supplier_product',p.source_product_id,
   'supplier_variant',case when r.variant_id is null then null else v.source_variant_id end));
 end loop;
 if total<=0 then raise exception 'Cart changed during checkout'; end if;
 select owner_id into strict reseller_owner from public.shops where id=p_shop;
 insert into public.orders(buyer_id,shop_id,subtotal_mwk,payment_method,address,checkout_key,
  supplier_acceptance,order_kind)
 values(u,p_shop,total,p_method,p_address,p_key,case when pending then 'pending' else 'none' end,'customer')
 returning id into oid;
 for r in select c.* from public.cart_items c where c.id=any(cart_ids) order by c.product_id,c.variant_id nulls first loop
  select * into strict p from public.products where id=r.product_id;
  select coalesce((prices->r.id::text->>'price')::bigint,p.price_mwk) into price;
  label:=null;
  if r.variant_id is not null then select product_variants.label into label from public.product_variants where id=r.variant_id; end if;
  insert into public.order_items(order_id,product_id,variant_id,product_title,variant_label,qty,unit_price_mwk)
   values(oid,p.id,r.variant_id,p.title,label,r.qty,price) returning id into item_id;
  supplier_shop:=(prices->r.id::text->>'supplier_shop')::uuid;
  if supplier_shop is not null then
   supplier_qty:=(prices->r.id::text->>'supplier_qty')::integer;
   source_price:=(prices->r.id::text->>'supplier_price')::bigint;
   select id into supplier_order from public.orders where parent_order_id=oid and shop_id=supplier_shop and order_kind='supplier';
   if supplier_order is null then
    insert into public.orders(buyer_id,shop_id,subtotal_mwk,payment_method,address,checkout_key,order_kind,parent_order_id,supplier_acceptance)
    values(reseller_owner,supplier_shop,source_price*supplier_qty,p_method,
     jsonb_build_object('address',(select location from public.shops where id=p_shop)),gen_random_uuid(),'supplier',oid,'pending')
    returning id into supplier_order;
   else
    update public.orders set subtotal_mwk=subtotal_mwk+source_price*supplier_qty where id=supplier_order;
   end if;
   select * into strict source from public.products where id=(prices->r.id::text->>'supplier_product')::uuid;
   label:=null;
   if prices->r.id::text->>'supplier_variant' is not null then
    select product_variants.label into label from public.product_variants where id=(prices->r.id::text->>'supplier_variant')::uuid;
   end if;
   insert into public.order_items(order_id,product_id,variant_id,product_title,variant_label,qty,unit_price_mwk,resale_order_item_id)
    values(supplier_order,source.id,nullif(prices->r.id::text->>'supplier_variant','')::uuid,source.title,label,
     supplier_qty,source_price,item_id);
   insert into public.notifications(user_id,title,body,data)
    select owner_id,'Wholesale order request','A reseller requested wholesale stock.',jsonb_build_object('order_id',supplier_order)
    from public.shops where id=supplier_shop;
  end if;
  delete from public.cart_items where id=r.id;
 end loop;
 insert into public.notifications(user_id,title,body,data)
  select owner_id,'New order','A new order was placed.',jsonb_build_object('order_id',oid) from public.shops where id=p_shop;
 return oid;
end $$;

create or replace function public.respond_to_supplier_order(p_order uuid,p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); child public.orders%rowtype; parent public.orders%rowtype; sib record; line record;
 pending_count integer; extra integer;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict child from public.orders where id=p_order;
 if child.order_kind<>'supplier' or child.supplier_acceptance<>'pending' or not doorstep_private.shop_team(child.shop_id) then
  raise exception 'Supplier order is not available to accept'; end if;
 select * into strict parent from public.orders where id=child.parent_order_id for update;
 select * into strict child from public.orders where id=p_order for update;
 if child.supplier_acceptance<>'pending' then raise exception 'Supplier order is no longer pending'; end if;
 if parent.status='cancelled' then raise exception 'The customer order has already been cancelled'; end if;
 if p_accept then
  for line in select oi.product_id,oi.variant_id from public.order_items oi where oi.order_id=child.id loop
   if not exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
    where p.id=line.product_id and p.status='active' and p.allow_resale and not p.resale_paused
     and s.status='published' and s.shop_type='wholesale') then
    raise exception 'Resale permission was withdrawn before supplier acceptance'; end if;
  end loop;
  update public.orders set supplier_acceptance='accepted' where id=child.id;
  select count(*) into pending_count from public.orders where parent_order_id=parent.id and order_kind='supplier' and supplier_acceptance='pending';
  if pending_count=0 then
   update public.orders set supplier_acceptance='accepted' where id=parent.id;
   for sib in select id from public.orders where parent_order_id=parent.id and order_kind='supplier' and supplier_acceptance='accepted' loop
    for line in select oi.qty,oi.resale_order_item_id,ci.qty as customer_qty,ci.product_id as reseller_product,
      ci.variant_id as reseller_variant from public.order_items oi join public.order_items ci on ci.id=oi.resale_order_item_id
      where oi.order_id=sib.id loop
      extra:=greatest(0,line.qty-line.customer_qty);
      if line.reseller_variant is null then update public.products set stock=stock+extra where id=line.reseller_product;
      else update public.product_variants set stock=stock+extra where id=line.reseller_variant; end if;
    end loop;
   end loop;
  end if;
 else
  for sib in select * from public.orders where parent_order_id=parent.id and order_kind='supplier' and supplier_acceptance in ('pending','accepted') for update loop
   for line in select oi.product_id,oi.variant_id,oi.qty,oi.resale_order_item_id,ci.qty as customer_qty,
      ci.product_id as reseller_product,ci.variant_id as reseller_variant
     from public.order_items oi join public.order_items ci on ci.id=oi.resale_order_item_id where oi.order_id=sib.id loop
    if line.variant_id is null then update public.products set stock=stock+line.qty where id=line.product_id;
    else update public.product_variants set stock=stock+line.qty where id=line.variant_id; end if;
    if line.reseller_variant is null then update public.products set stock=stock+line.customer_qty where id=line.reseller_product;
    else update public.product_variants set stock=stock+line.customer_qty where id=line.reseller_variant; end if;
   end loop;
   update public.orders set supplier_acceptance=case when id=p_order then 'rejected' else 'cancelled' end,status='cancelled'
    where id=sib.id;
  end loop;
  for line in select product_id,variant_id,qty from public.order_items where order_id=parent.id
   and not exists(select 1 from public.order_items si where si.resale_order_item_id=order_items.id) loop
   if line.variant_id is null then update public.products set stock=stock+line.qty where id=line.product_id;
   else update public.product_variants set stock=stock+line.qty where id=line.variant_id; end if;
  end loop;
  update public.orders set status='cancelled',supplier_acceptance='rejected' where id=parent.id;
 end if;
end $$;
revoke all on function public.respond_to_supplier_order(uuid,boolean) from public,anon;
grant execute on function public.respond_to_supplier_order(uuid,boolean) to authenticated;

create or replace function public.advance_order(p_order uuid,p_stage public.order_stage) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; u uuid:=(select auth.uid());
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict o from public.orders where id=p_order for update;
 if o.supplier_acceptance='pending' then raise exception 'Wait for the supplier to accept the wholesale order'; end if;
 if not ((o.status='ordered' and p_stage='packed' and doorstep_private.shop_team(o.shop_id))
  or (o.status='with_courier' and p_stage='arrived' and doorstep_private.shop_team(o.shop_id))
  or (o.status='arrived' and p_stage='received' and o.buyer_id=u)) then
  raise exception 'Order transition not permitted'; end if;
 update public.orders set status=p_stage where id=p_order;
end $$;

create or replace view public.product_catalog_prices with (security_invoker=true) as
 with base as (
  select p.id as product_id,p.shop_id,null::uuid as variant_id,p.price_mwk as base_price_mwk
  from public.products p where p.status='active' and not p.resale_paused
  union all
  select p.id,p.shop_id,v.id,v.price_mwk from public.products p join public.product_variants v on v.product_id=p.id
  where p.status='active' and not p.resale_paused
 )
 select b.product_id,b.variant_id,b.base_price_mwk,
  greatest(1,round(public.product_price_tier(b.product_id,b.base_price_mwk,1)*(100-coalesce(d.discount,0))/100.0)::bigint) as price_mwk
 from base b left join lateral (
  select max(x.discount_pct) as discount from public.promotions x
  where x.shop_id=b.shop_id and (x.product_id is null or x.product_id=b.product_id)
   and x.is_active and x.starts_at<=now() and x.ends_at>now()
 ) d on true;
revoke all on public.product_catalog_prices from public,anon,authenticated;
grant select on public.product_catalog_prices to anon,authenticated;
