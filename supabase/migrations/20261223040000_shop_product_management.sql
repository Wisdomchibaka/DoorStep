begin;

create view public.product_rating_summary
with (security_invoker=true,security_barrier=true) as
select r.product_id,round(avg(r.rating)::numeric,1) as average_rating,count(*)::bigint as review_count
from public.product_reviews r
join public.products p on p.id=r.product_id
join doorstep_private.shop_public_directory d on d.id=p.shop_id
where not r.is_hidden and p.status='active'
group by r.product_id;
revoke all on public.product_rating_summary from public,anon,authenticated;
grant select on public.product_rating_summary to anon,authenticated;

create view public.shop_owner_product_management
with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.brand,p.description,p.price_mwk,p.stock,
  p.reserved_stock,p.status,p.created_at,p.unit
from public.products p
join public.shops s on s.id=p.shop_id
where s.owner_id=(select auth.uid());
revoke all on public.shop_owner_product_management from public,anon,authenticated;
grant select on public.shop_owner_product_management to authenticated;

create view public.shop_owner_variant_management
with (security_barrier=true) as
select v.id,v.product_id,v.label,v.price_mwk,v.stock,v.reserved_stock
from public.product_variants v
join public.products p on p.id=v.product_id
join public.shops s on s.id=p.shop_id
where s.owner_id=(select auth.uid());
revoke all on public.shop_owner_variant_management from public,anon,authenticated;
grant select on public.shop_owner_variant_management to authenticated;

create function public.shop_catalog_page(
  p_shop uuid,
  p_query text default null,
  p_category uuid default null,
  p_brand text default null,
  p_in_stock boolean default false,
  p_pickup boolean default false,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_sort text default 'newest',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table(
  id uuid,
  shop_id uuid,
  category_id uuid,
  title text,
  description text,
  price_mwk bigint,
  base_price_mwk bigint,
  stock integer,
  status public.product_status,
  created_at timestamptz,
  unit text,
  brand text,
  total_count bigint
)
language sql stable security invoker set search_path = '' as $$
  with priced as (
    select p.id,p.shop_id,p.category_id,p.title,p.description,p.status,p.created_at,p.unit,p.brand,
      coalesce(cp.price_mwk,p.price_mwk)::bigint as price_mwk,
      coalesce(cp.base_price_mwk,p.price_mwk)::bigint as base_price_mwk,
      case when coalesce(v.has_variants,false) then coalesce(v.stock,0) else p.stock end::integer as stock
    from public.product_storefront p
    join public.shop_storefront s on s.id=p.shop_id
    left join lateral (
      select min(price_mwk)::bigint as price_mwk,min(base_price_mwk)::bigint as base_price_mwk
      from public.product_catalog_prices
      where product_id=p.id
        and (variant_id is not null or not exists(
          select 1 from public.product_options options where options.product_id=p.id
        ))
    ) cp on true
    left join lateral (
      select count(*)>0 as has_variants,coalesce(sum(stock),0)::integer as stock
      from public.product_options
      where product_id=p.id
    ) v on true
    where p.shop_id=p_shop
      and p.status='active'
      and (coalesce(trim(p_query),'')='' or position(lower(trim(p_query)) in lower(concat_ws(' ',p.title,p.description,p.brand)))>0)
      and (p_category is null or p.category_id=p_category)
      and (coalesce(trim(p_brand),'')='' or lower(p.brand)=lower(trim(p_brand)))
      and (not coalesce(p_in_stock,false) or case when coalesce(v.has_variants,false) then coalesce(v.stock,0)>0 else p.stock>0 end)
      and (not coalesce(p_pickup,false) or nullif(btrim(s.pickup_note),'') is not null)
      and (p_min_price is null or coalesce(cp.price_mwk,p.price_mwk)>=p_min_price)
      and (p_max_price is null or coalesce(cp.price_mwk,p.price_mwk)<=p_max_price)
  )
  select id,shop_id,category_id,title,description,price_mwk,base_price_mwk,stock,status,created_at,unit,brand,
    count(*) over() as total_count
  from priced
  order by
    case when p_sort='price_asc' then price_mwk end asc,
    case when p_sort='price_desc' then price_mwk end desc,
    case when p_sort='name_asc' then lower(title) end asc,
    created_at desc,id
  limit least(greatest(coalesce(p_limit,24),1),48)
  offset least(greatest(coalesce(p_offset,0),0),100000)
$$;
revoke all on function public.shop_catalog_page(uuid,text,uuid,text,boolean,boolean,bigint,bigint,text,integer,integer) from public;
grant execute on function public.shop_catalog_page(uuid,text,uuid,text,boolean,boolean,bigint,bigint,text,integer,integer) to anon,authenticated;

create function public.set_shop_product_stock(
  p_shop uuid,p_product uuid,p_variant uuid,p_stock integer
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  product_shop uuid;
  shop_owner uuid;
  reserved integer;
begin
  if p_stock<0 or p_stock>1000000000 then
    raise exception using errcode='22023',message='Enter a stock value between 0 and 1,000,000,000.';
  end if;
  select p.shop_id,s.owner_id into product_shop,shop_owner
  from public.products p join public.shops s on s.id=p.shop_id
  where p.id=p_product for update of p;
  if not found or product_shop is distinct from p_shop or shop_owner is distinct from (select auth.uid()) then
    raise exception using errcode='42501',message='Product not found or not owned by you.';
  end if;

  if p_variant is null then
    select reserved_stock into reserved from public.products where id=p_product;
    if p_stock<reserved then
      raise exception using errcode='23514',message='Stock cannot be lower than the quantity reserved in customer bags.';
    end if;
    update public.products set stock=p_stock,updated_at=now() where id=p_product;
  else
    select reserved_stock into reserved
    from public.product_variants where id=p_variant and product_id=p_product for update;
    if not found then
      raise exception using errcode='22023',message='Product option not found.';
    end if;
    if p_stock<reserved then
      raise exception using errcode='23514',message='Option stock cannot be lower than the quantity reserved in customer bags.';
    end if;
    update public.product_variants set stock=p_stock,updated_at=now()
    where id=p_variant and product_id=p_product;
  end if;
end $$;
revoke all on function public.set_shop_product_stock(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.set_shop_product_stock(uuid,uuid,uuid,integer) to authenticated;

create function public.set_shop_product_status(p_shop uuid,p_product uuid,p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  product_shop uuid;
  shop_owner uuid;
  product_status public.product_status;
  reserved integer;
begin
  if p_status not in ('active','archived') then
    raise exception using errcode='22023',message='Product status must be active or archived.';
  end if;
  select p.shop_id,s.owner_id,p.status,p.reserved_stock
  into product_shop,shop_owner,product_status,reserved
  from public.products p join public.shops s on s.id=p.shop_id
  where p.id=p_product for update of p;
  if not found or product_shop is distinct from p_shop or shop_owner is distinct from (select auth.uid()) then
    raise exception using errcode='42501',message='Product not found or not owned by you.';
  end if;

  if p_status='archived' then
    if product_status='archived' then return; end if;
    perform 1 from public.product_variants v
    where v.product_id=p_product order by v.id for update;
    if reserved>0 or exists(
      select 1 from public.product_variants v where v.product_id=p_product and v.reserved_stock>0
    ) then
      raise exception using errcode='23514',message='Remove this product from customer bags before archiving it.';
    end if;
  end if;
  update public.products set status=p_status::public.product_status,updated_at=now()
  where id=p_product;
end $$;
revoke all on function public.set_shop_product_status(uuid,uuid,text) from public,anon;
grant execute on function public.set_shop_product_status(uuid,uuid,text) to authenticated;

create or replace function public.reserve_cart_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  available integer;
  old_product uuid;
  old_variant uuid;
  old_qty integer;
  product_status public.product_status;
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
    perform 1 from public.products
    where id in (old.product_id,new.product_id) order by id for update;
    old_product:=old.product_id;
    old_variant:=old.variant_id;
    old_qty:=old.qty;
    if old_variant is null then
      update public.products set reserved_stock=greatest(0,reserved_stock-old_qty)
      where id=old_product;
    else
      update public.product_variants set reserved_stock=greatest(0,reserved_stock-old_qty)
      where id=old_variant and product_id=old_product;
    end if;
  else
    perform 1 from public.products where id=new.product_id for update;
  end if;

  select status into product_status from public.products where id=new.product_id;
  if product_status is distinct from 'active'::public.product_status then
    raise exception using errcode='23514',message='Product is no longer available.';
  end if;

  if new.variant_id is null then
    select stock-reserved_stock into available
    from public.products where id=new.product_id;
    if available is null then raise exception 'Product is no longer available'; end if;
    if available<new.qty then raise exception 'There is not enough available stock'; end if;
    update public.products set reserved_stock=reserved_stock+new.qty where id=new.product_id;
  else
    select stock-reserved_stock into available
    from public.product_variants where id=new.variant_id and product_id=new.product_id for update;
    if available is null then raise exception 'Product option is no longer available'; end if;
    if available<new.qty then raise exception 'There is not enough available stock for this option'; end if;
    update public.product_variants set reserved_stock=reserved_stock+new.qty
    where id=new.variant_id and product_id=new.product_id;
  end if;
  return new;
end $$;
revoke all on function public.reserve_cart_stock() from public,anon,authenticated;

create function public.delete_shop_draft_product(p_shop uuid,p_product uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare product_shop uuid; shop_owner uuid; product_status public.product_status;
begin
  select p.shop_id,s.owner_id,p.status into product_shop,shop_owner,product_status
  from public.products p join public.shops s on s.id=p.shop_id
  where p.id=p_product for update of p;
  if not found or product_shop is distinct from p_shop or shop_owner is distinct from (select auth.uid()) then
    raise exception using errcode='42501',message='Product not found or not owned by you.';
  end if;
  if product_status<>'draft'
    or exists(select 1 from public.order_items i where i.product_id=p_product)
    or exists(select 1 from public.cart_items c where c.product_id=p_product)
  then
    raise exception using errcode='23514',message='Only an unused draft product can be deleted during failed creation.';
  end if;
  delete from public.products where id=p_product;
end $$;
revoke all on function public.delete_shop_draft_product(uuid,uuid) from public,anon;
grant execute on function public.delete_shop_draft_product(uuid,uuid) to authenticated;

revoke update(stock,status,reserved_stock) on public.products from authenticated;
revoke update(stock,reserved_stock) on public.product_variants from authenticated;
revoke select(reserved_stock) on public.products from authenticated;
revoke select(reserved_stock) on public.product_variants from authenticated;

commit;
