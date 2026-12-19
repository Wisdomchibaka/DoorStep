-- Page C: shop profile fields, publication controls and safe storefront projection.
alter table public.shops
 add column if not exists shop_type text not null default 'retail' check (shop_type in ('retail','wholesale')),
 add column if not exists tagline text not null default '',
 add column if not exists status text not null default 'published' check (status in ('draft','published','paused')),
 add column if not exists phone text,
 add column if not exists whatsapp text,
 add column if not exists email text,
 add column if not exists show_phone boolean not null default false,
 add column if not exists show_whatsapp boolean not null default false,
 add column if not exists show_email boolean not null default false,
 add column if not exists sourcing_note text not null default '',
 add column if not exists published_at timestamptz;
-- Existing rows stay published; new shops must pass publish_shop before becoming public.
alter table public.shops alter column status set default 'draft';

create index if not exists shops_public_directory_idx on public.shops(created_at desc) where status='published';

drop policy if exists doorstep_shops_read on public.shops;
create policy doorstep_shops_read on public.shops for select to anon,authenticated
 using(status='published' or owner_id=(select auth.uid()));

drop policy if exists doorstep_categories_read on public.categories;
create policy doorstep_categories_read on public.categories for select to anon,authenticated
 using(exists(select 1 from public.shops s where s.id=shop_id and
  (s.status='published' or s.owner_id=(select auth.uid()))));

drop policy if exists doorstep_products_read on public.products;
create policy doorstep_products_read on public.products for select to anon,authenticated
 using((status='active' and exists(select 1 from public.shops s where s.id=shop_id and s.status='published'))
  or exists(select 1 from public.shops s where s.id=shop_id and s.owner_id=(select auth.uid())));

drop policy if exists doorstep_photos_read on public.product_photos;
create policy doorstep_photos_read on public.product_photos for select to anon,authenticated
 using(exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
  where p.id=product_id and p.status='active' and s.status='published'));
drop policy if exists doorstep_variants_read on public.product_variants;
create policy doorstep_variants_read on public.product_variants for select to anon,authenticated
 using(exists(select 1 from public.products p join public.shops s on s.id=p.shop_id
  where p.id=product_id and p.status='active' and s.status='published'));

-- Prevent a public base-table SELECT from exposing contact data when a visibility toggle is off.
revoke select on public.shops from anon,authenticated;
grant select(id,owner_id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,status,
 is_pinned,pinned_until,created_at,updated_at,published_at) on public.shops to anon,authenticated;
-- Contact columns are readable only through the masked view below.

create or replace view public.shop_storefront with (security_barrier=true) as
 select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,s.location,
  s.shop_type,s.status,s.published_at,s.created_at,
  case when auth.uid()=s.owner_id or s.show_phone then s.phone else null end as phone,
  case when auth.uid()=s.owner_id or s.show_whatsapp then s.whatsapp else null end as whatsapp,
  case when auth.uid()=s.owner_id or s.show_email then s.email else null end as email,
  s.show_phone,s.show_whatsapp,s.show_email,s.sourcing_note
 from public.shops s
 where s.status='published' or s.owner_id=auth.uid();
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

create or replace view public.shop_rating_summary with (security_barrier=true) as
 select p.shop_id,round(avg(r.rating)::numeric,1) as average_rating,count(*)::bigint as review_count
 from public.product_reviews r join public.products p on p.id=r.product_id
 join public.shops s on s.id=p.shop_id
 where not r.is_hidden and p.status='active' and s.status='published'
 group by p.shop_id;
revoke all on public.shop_rating_summary from public,anon,authenticated;
grant select on public.shop_rating_summary to anon,authenticated;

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
 update public.shops set status='published',published_at=coalesce(published_at,now()),updated_at=now() where id=p_shop;
end $$;
revoke all on function public.publish_shop(uuid) from public,anon;
grant execute on function public.publish_shop(uuid) to authenticated;

create or replace function public.set_shop_status(p_shop uuid,p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if p_status not in ('paused','published') then raise exception 'Invalid shop status'; end if;
 if not exists(select 1 from public.shops where id=p_shop and owner_id=(select auth.uid())) then
  raise exception 'Shop not found or not owned by you' using errcode='42501';
 end if;
 if p_status='published' then perform public.publish_shop(p_shop);
 else update public.shops set status='paused',updated_at=now() where id=p_shop; end if;
end $$;
revoke all on function public.set_shop_status(uuid,text) from public,anon;
grant execute on function public.set_shop_status(uuid,text) to authenticated;

grant update(name,slug,story,tagline,logo_url,cover_url,location,shop_type,phone,whatsapp,email,
 show_phone,show_whatsapp,show_email,sourcing_note) on public.shops to authenticated;
grant insert(owner_id,name,slug,story,tagline,logo_url,cover_url,location,shop_type,phone,whatsapp,email,
 show_phone,show_whatsapp,show_email,sourcing_note) on public.shops to authenticated;
