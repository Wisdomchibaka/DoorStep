begin;

alter table public.shops
  add column if not exists opening_hours_json text not null default '',
  add column if not exists low_stock_threshold integer not null default 5
  constraint shops_low_stock_threshold_check check (low_stock_threshold between 1 and 1000000000);

alter table public.products
  add column if not exists reserved_stock integer not null default 0
  constraint products_reserved_stock_check check (reserved_stock between 0 and 1000000000);

alter table public.product_variants
  add column if not exists reserved_stock integer not null default 0
  constraint product_variants_reserved_stock_check check (reserved_stock between 0 and 1000000000);

alter table doorstep_private.shop_public_directory
  add column if not exists opening_hours_json text not null default '',
  add column if not exists low_stock_threshold integer not null default 5;

drop trigger if exists sync_shop_public_directory on public.shops;

create or replace function doorstep_private.sync_shop_public_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    delete from doorstep_private.shop_public_directory where id=old.id;
    return old;
  end if;
  if new.status='published' and new.approval_status='approved' then
    insert into doorstep_private.shop_public_directory(
      id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
      published_at,created_at,opening_hours,warranty_note,pickup_note,
      opening_hours_json,low_stock_threshold
    ) values (
      new.id,new.name,new.slug,new.story,new.tagline,new.logo_url,new.cover_url,new.location,
      case when new.show_phone then new.phone end,
      case when new.show_whatsapp then new.whatsapp end,
      case when new.show_email then new.email end,
      new.published_at,new.created_at,new.opening_hours,new.warranty_note,new.pickup_note,
      new.opening_hours_json,new.low_stock_threshold
    )
    on conflict(id) do update set
      name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
      logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
      phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
      published_at=excluded.published_at,created_at=excluded.created_at,
      opening_hours=excluded.opening_hours,warranty_note=excluded.warranty_note,pickup_note=excluded.pickup_note,
      opening_hours_json=excluded.opening_hours_json,low_stock_threshold=excluded.low_stock_threshold;
  else
    delete from doorstep_private.shop_public_directory where id=new.id;
  end if;
  return new;
end $$;
revoke all on function doorstep_private.sync_shop_public_directory() from public,anon,authenticated;

create trigger sync_shop_public_directory
  after insert or delete or update of
    name,slug,story,tagline,logo_url,cover_url,location,status,
    phone,whatsapp,email,show_phone,show_whatsapp,show_email,published_at,approval_status,
    opening_hours,warranty_note,pickup_note,opening_hours_json,low_stock_threshold
  on public.shops for each row execute function doorstep_private.sync_shop_public_directory();

insert into doorstep_private.shop_public_directory(
  id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  published_at,created_at,opening_hours,warranty_note,pickup_note,
  opening_hours_json,low_stock_threshold
)
select id,name,slug,story,tagline,logo_url,cover_url,location,
  case when show_phone then phone end,
  case when show_whatsapp then whatsapp end,
  case when show_email then email end,
  published_at,created_at,opening_hours,warranty_note,pickup_note,
  opening_hours_json,low_stock_threshold
from public.shops
where status='published' and approval_status='approved'
on conflict(id) do update set
  name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
  logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
  phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
  published_at=excluded.published_at,created_at=excluded.created_at,
  opening_hours=excluded.opening_hours,warranty_note=excluded.warranty_note,pickup_note=excluded.pickup_note,
  opening_hours_json=excluded.opening_hours_json,low_stock_threshold=excluded.low_stock_threshold;

create or replace view public.shop_storefront
  with (security_invoker=true,security_barrier=true) as
select id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  published_at,created_at,opening_hours,warranty_note,pickup_note,
  opening_hours_json,low_stock_threshold
from doorstep_private.shop_public_directory;
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

create or replace view public.shop_owner_details
  with (security_barrier=true) as
select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,s.location,
  s.status,s.approval_status,s.phone,s.whatsapp,s.email,s.show_phone,s.show_whatsapp,s.show_email,
  s.reviewed_at,s.reviewed_by,s.published_at,s.created_at,
  s.opening_hours,s.warranty_note,s.pickup_note,s.opening_hours_json,s.low_stock_threshold
from public.shops s
where s.owner_id=(select auth.uid()) or (select doorstep_private.is_admin());
revoke all on public.shop_owner_details from public,anon,authenticated;
grant select on public.shop_owner_details to authenticated;

create or replace view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
  p.created_at,p.updated_at,p.unit,p.brand
from public.products p
join doorstep_private.shop_public_directory s on s.id=p.shop_id
where p.status='active'
   or exists(select 1 from public.shops owner_shop
      where owner_shop.id=p.shop_id and owner_shop.owner_id=auth.uid());
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

revoke all on public.products from public,anon,authenticated;
grant select(id,shop_id,category_id,title,description,price_mwk,stock,status,created_at,updated_at,unit,brand)
  on public.products to anon,authenticated;
grant insert(shop_id,category_id,title,description,price_mwk,stock,status,unit,brand)
  on public.products to authenticated;
grant update(category_id,title,description,price_mwk,stock,status,unit,brand)
  on public.products to authenticated;
grant update(reserved_stock) on public.products to authenticated;
grant select(reserved_stock) on public.products to authenticated;
grant update(reserved_stock) on public.product_variants to authenticated;
grant select(reserved_stock,stock) on public.product_variants to authenticated;

create or replace function public.reserve_cart_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  available integer;
  old_variant uuid;
  old_product uuid;
  old_qty integer;
begin
  if tg_op='DELETE' then
    if old.variant_id is null then
      update public.products set reserved_stock=greatest(0,reserved_stock-old.qty)
      where id=old.product_id;
    else
      update public.product_variants set reserved_stock=greatest(0,reserved_stock-old.qty)
      where id=old.variant_id and product_id=old.product_id;
    end if;
    return old;
  end if;

  if tg_op='UPDATE' then
    old_variant:=old.variant_id;
    old_product:=old.product_id;
    old_qty:=old.qty;
    if old_variant is null then
      update public.products set reserved_stock=greatest(0,reserved_stock-old_qty)
      where id=old_product;
    else
      update public.product_variants set reserved_stock=greatest(0,reserved_stock-old_qty)
      where id=old_variant and product_id=old_product;
    end if;
  end if;

  if new.variant_id is null then
    select stock-reserved_stock into available
    from public.products where id=new.product_id for update;
    if available is null then raise exception 'Product is no longer available'; end if;
    if available < new.qty then raise exception 'There is not enough available stock'; end if;
    update public.products set reserved_stock=reserved_stock+new.qty where id=new.product_id;
  else
    select stock-reserved_stock into available
    from public.product_variants where id=new.variant_id and product_id=new.product_id for update;
    if available is null then raise exception 'Product option is no longer available'; end if;
    if available < new.qty then raise exception 'There is not enough available stock for this option'; end if;
    update public.product_variants set reserved_stock=reserved_stock+new.qty
    where id=new.variant_id and product_id=new.product_id;
  end if;
  return new;
end $$;
revoke all on function public.reserve_cart_stock() from public,anon,authenticated;

drop trigger if exists reserve_cart_stock on public.cart_items;
create trigger reserve_cart_stock
  after insert or update or delete on public.cart_items
  for each row execute function public.reserve_cart_stock();

create or replace function public.restock_cancelled_order()
returns trigger language plpgsql security definer set search_path = '' as $$
declare item record;
begin
  if old.status='cancelled' or new.status<> 'cancelled' then return new; end if;
  for item in select product_id,variant_id,qty from public.order_items where order_id=new.id
  loop
    if item.variant_id is null then
      update public.products set stock=stock+item.qty where id=item.product_id;
    else
      update public.product_variants set stock=stock+item.qty where id=item.variant_id;
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.restock_cancelled_order() from public,anon,authenticated;
drop trigger if exists restock_cancelled_order on public.orders;
create trigger restock_cancelled_order
  after update of status on public.orders
  for each row execute function public.restock_cancelled_order();

do $$
begin
  if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
    return;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public'
      and tablename='products'
  ) then
    alter publication supabase_realtime add table public.products;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public'
      and tablename='product_variants'
  ) then
    alter publication supabase_realtime add table public.product_variants;
  end if;
end $$;

revoke all on public.shops from public,anon,authenticated;
grant select(id) on public.shops to authenticated;
grant insert(owner_id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email,opening_hours,warranty_note,pickup_note,
  opening_hours_json,low_stock_threshold)
  on public.shops to authenticated;
grant update(name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email,opening_hours,warranty_note,pickup_note,
  opening_hours_json,low_stock_threshold)
  on public.shops to authenticated;

commit;
