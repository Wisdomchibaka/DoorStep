begin;

create or replace function doorstep_private.contains_contact_details(p_text text)
returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    p_text ~* '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[A-Za-z]{2,}'
    or p_text ~* '(^|[^[:alnum:]])(https?://|www[.]|wa[.]me([/]|$)|whatsapp[.]com|t[.]me|telegram[.]me|facebook[.]com|instagram[.]com|tiktok[.]com|twitter[.]com|x[.]com|snapchat[.]com|tel:|mailto:)'
    or p_text ~* '(^|[^[:alnum:]])(?:[+]|00)[[:space:].()/-]*[0-9]([[:space:].()/-]*[0-9]){7,14}([^[:alnum:]]|$)'
    or p_text ~* '(^|[^[:alnum:]])0?[89][0-9]([[:space:].()/-]*[0-9]){7}([^[:alnum:]]|$)',
    false
  )
$$;
revoke all on function doorstep_private.contains_contact_details(text) from public,anon,authenticated;

create or replace function doorstep_private.public_text(p_text text)
returns text
language sql immutable security definer set search_path = '' as $$
  select case
    when doorstep_private.contains_contact_details(p_text) then ''
    else p_text
  end
$$;
revoke all on function doorstep_private.public_text(text) from public;
grant execute on function doorstep_private.public_text(text) to anon,authenticated;

create or replace function doorstep_private.guard_public_contact_text()
returns trigger language plpgsql security definer set search_path = '' as $$
declare row_data jsonb:=to_jsonb(new); content text;
begin
  case tg_table_name
    when 'shops' then
      content:=concat_ws(' ',row_data->>'name',row_data->>'slug',row_data->>'location',row_data->>'story',
        row_data->>'tagline',row_data->>'opening_hours',row_data->>'warranty_note',
        row_data->>'pickup_note',row_data->>'opening_hours_json');
    when 'products' then
      content:=concat_ws(' ',row_data->>'title',row_data->>'brand',row_data->>'description',row_data->>'unit');
    when 'categories' then
      content:=row_data->>'name';
    when 'product_variants' then
      content:=row_data->>'label';
    when 'product_reviews' then
      content:=row_data->>'comment';
    when 'promotions' then
      content:=row_data->>'title';
    else
      raise exception 'Unsupported public-content table: %',tg_table_name;
  end case;

  if doorstep_private.contains_contact_details(content) then
    raise exception using
      errcode='23514',
      message='Public shop and product text cannot contain phone numbers, email addresses, or external contact links.';
  end if;
  return new;
end $$;
revoke all on function doorstep_private.guard_public_contact_text() from public,anon,authenticated;

drop trigger if exists guard_public_contact_text on public.shops;
create trigger guard_public_contact_text before insert or update of
  name,slug,location,story,tagline,opening_hours,warranty_note,pickup_note,opening_hours_json
  on public.shops for each row execute function doorstep_private.guard_public_contact_text();

drop trigger if exists guard_public_contact_text on public.products;
create trigger guard_public_contact_text before insert or update of
  title,brand,description,unit
  on public.products for each row execute function doorstep_private.guard_public_contact_text();

drop trigger if exists guard_public_contact_text on public.categories;
create trigger guard_public_contact_text before insert or update of name
  on public.categories for each row execute function doorstep_private.guard_public_contact_text();

drop trigger if exists guard_public_contact_text on public.product_variants;
create trigger guard_public_contact_text before insert or update of label
  on public.product_variants for each row execute function doorstep_private.guard_public_contact_text();

drop trigger if exists guard_public_contact_text on public.product_reviews;
create trigger guard_public_contact_text before insert or update of comment
  on public.product_reviews for each row execute function doorstep_private.guard_public_contact_text();

drop trigger if exists guard_public_contact_text on public.promotions;
create trigger guard_public_contact_text before insert or update of title
  on public.promotions for each row execute function doorstep_private.guard_public_contact_text();

-- Stop copying contacts into the public directory; retain existing seller data
-- on public.shops and in the owner-only shop_owner_details view.
create or replace function doorstep_private.sync_shop_public_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    delete from doorstep_private.shop_public_directory where id=old.id;
    return old;
  end if;
  if new.status='published' and new.approval_status='approved' then
    insert into doorstep_private.shop_public_directory(
      id,name,slug,story,tagline,logo_url,cover_url,location,published_at,created_at,
      opening_hours,warranty_note,pickup_note,opening_hours_json,low_stock_threshold
    ) values (
      new.id,new.name,new.slug,doorstep_private.public_text(new.story),
      doorstep_private.public_text(new.tagline),new.logo_url,new.cover_url,
      doorstep_private.public_text(new.location),new.published_at,new.created_at,
      doorstep_private.public_text(new.opening_hours),doorstep_private.public_text(new.warranty_note),
      doorstep_private.public_text(new.pickup_note),new.opening_hours_json,new.low_stock_threshold
    )
    on conflict(id) do update set
      name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
      logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
      published_at=excluded.published_at,created_at=excluded.created_at,
      opening_hours=excluded.opening_hours,warranty_note=excluded.warranty_note,
      pickup_note=excluded.pickup_note,opening_hours_json=excluded.opening_hours_json,
      low_stock_threshold=excluded.low_stock_threshold;
  else
    delete from doorstep_private.shop_public_directory where id=new.id;
  end if;
  return new;
end $$;
revoke all on function doorstep_private.sync_shop_public_directory() from public,anon,authenticated;

drop trigger if exists sync_shop_public_directory on public.shops;
create trigger sync_shop_public_directory
  after insert or delete or update of
    name,slug,story,tagline,logo_url,cover_url,location,status,published_at,approval_status,
    opening_hours,warranty_note,pickup_note,opening_hours_json,low_stock_threshold
  on public.shops for each row execute function doorstep_private.sync_shop_public_directory();

-- Keep the old public view name, but expose only sanitized storefront fields.
drop view if exists public.shop_rating_summary;
drop view if exists public.shop_storefront;
create view public.shop_storefront with (security_barrier=true) as
select id,
  coalesce(nullif(doorstep_private.public_text(name),''),'Shop details unavailable') as name,
  doorstep_private.public_text(slug) as slug,doorstep_private.public_text(story) as story,
  doorstep_private.public_text(tagline) as tagline,logo_url,cover_url,
  doorstep_private.public_text(location) as location,published_at,created_at,
  doorstep_private.public_text(opening_hours) as opening_hours,
  doorstep_private.public_text(warranty_note) as warranty_note,
  doorstep_private.public_text(pickup_note) as pickup_note,
  doorstep_private.public_text(opening_hours_json) as opening_hours_json,low_stock_threshold
from doorstep_private.shop_public_directory;
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

create view public.shop_rating_summary with (security_invoker=true,security_barrier=true) as
select p.shop_id,round(avg(r.rating)::numeric,1) as average_rating,count(*)::bigint as review_count
from public.product_reviews r
join public.products p on p.id=r.product_id
join public.shop_storefront s on s.id=p.shop_id
where not r.is_hidden and p.status='active'
group by p.shop_id;
revoke all on public.shop_rating_summary from public,anon,authenticated;
grant select on public.shop_rating_summary to anon,authenticated;

create or replace view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,
  coalesce(nullif(doorstep_private.public_text(p.title),''),'Product details unavailable') as title,
  doorstep_private.public_text(p.description) as description,
  p.price_mwk,greatest(0,p.stock-p.reserved_stock)::integer as stock,p.status,
  p.created_at,p.updated_at,doorstep_private.public_text(p.unit) as unit,
  doorstep_private.public_text(p.brand) as brand
from public.products p
join doorstep_private.shop_public_directory s on s.id=p.shop_id
where p.status='active'
   or exists(select 1 from public.shops owner_shop
      where owner_shop.id=p.shop_id and owner_shop.owner_id=(select auth.uid()))
   or exists(select 1 from public.cart_items c
      where c.product_id=p.id and c.user_id=(select auth.uid()));
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

create view public.category_storefront with (security_barrier=true) as
select c.id,c.shop_id,doorstep_private.public_text(c.name) as name,c.sort_order
from public.categories c
where exists(select 1 from doorstep_private.shop_public_directory d where d.id=c.shop_id)
   or exists(select 1 from public.shops s where s.id=c.shop_id and s.owner_id=(select auth.uid()));
revoke all on public.category_storefront from public,anon,authenticated;
grant select on public.category_storefront to anon,authenticated;

create view public.product_options with (security_barrier=true) as
select v.id,v.product_id,
  coalesce(nullif(doorstep_private.public_text(v.label),''),'Option details unavailable') as label,
  v.price_mwk,greatest(0,v.stock-v.reserved_stock)::integer as stock,v.created_at,v.updated_at
from public.product_variants v
where exists(select 1 from public.product_storefront p where p.id=v.product_id);
revoke all on public.product_options from public,anon,authenticated;
grant select on public.product_options to anon,authenticated;

create view public.product_reviews_public with (security_barrier=true) as
select r.id,r.product_id,r.rating,doorstep_private.public_text(r.comment) as comment,r.created_at
from public.product_reviews r
join public.products p on p.id=r.product_id
join doorstep_private.shop_public_directory d on d.id=p.shop_id
where not r.is_hidden and p.status='active';
revoke all on public.product_reviews_public from public,anon,authenticated;
grant select on public.product_reviews_public to anon,authenticated;

-- Base tables stay writable under their existing owner policies, but public
-- reads use sanitized views instead of returning raw user-entered text.
revoke select on public.categories,public.promotions,public.product_reviews from anon,authenticated;
revoke select on public.products,public.product_variants from anon,authenticated;
grant select(id,shop_id,sort_order) on public.categories to anon,authenticated;
grant select(shop_id,product_id,discount_pct,starts_at,ends_at,is_active)
  on public.promotions to anon,authenticated;
grant select(product_id,rating,is_hidden) on public.product_reviews to anon,authenticated;
grant select(id,shop_id,category_id,price_mwk,stock,status,created_at,updated_at)
  on public.products to anon,authenticated;
grant select(reserved_stock) on public.products to authenticated;
grant select(id,product_id,price_mwk,stock,created_at,updated_at)
  on public.product_variants to anon,authenticated;
grant select(reserved_stock,stock) on public.product_variants to authenticated;

-- Helpers referenced by RLS remain column-limited; public views run as owner.
revoke select on doorstep_private.shop_public_directory from public,anon,authenticated;
grant select(id) on doorstep_private.shop_public_directory to anon,authenticated;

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

commit;
