begin;

alter table public.shops
  add column if not exists opening_hours text not null default '',
  add column if not exists warranty_note text not null default '',
  add column if not exists pickup_note text not null default '';

alter table public.products
  add column if not exists brand text not null default '';

alter table doorstep_private.shop_public_directory
  add column if not exists opening_hours text not null default '',
  add column if not exists warranty_note text not null default '',
  add column if not exists pickup_note text not null default '';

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
      published_at,created_at,opening_hours,warranty_note,pickup_note
    ) values (
      new.id,new.name,new.slug,new.story,new.tagline,new.logo_url,new.cover_url,new.location,
      case when new.show_phone then new.phone end,
      case when new.show_whatsapp then new.whatsapp end,
      case when new.show_email then new.email end,
      new.published_at,new.created_at,new.opening_hours,new.warranty_note,new.pickup_note
    )
    on conflict(id) do update set
      name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
      logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
      phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
      published_at=excluded.published_at,created_at=excluded.created_at,
      opening_hours=excluded.opening_hours,warranty_note=excluded.warranty_note,
      pickup_note=excluded.pickup_note;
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
    opening_hours,warranty_note,pickup_note
  on public.shops for each row execute function doorstep_private.sync_shop_public_directory();

insert into doorstep_private.shop_public_directory(
  id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  published_at,created_at,opening_hours,warranty_note,pickup_note
)
select id,name,slug,story,tagline,logo_url,cover_url,location,
  case when show_phone then phone end,
  case when show_whatsapp then whatsapp end,
  case when show_email then email end,
  published_at,created_at,opening_hours,warranty_note,pickup_note
from public.shops
where status='published' and approval_status='approved'
on conflict(id) do update set
  name=excluded.name,slug=excluded.slug,story=excluded.story,tagline=excluded.tagline,
  logo_url=excluded.logo_url,cover_url=excluded.cover_url,location=excluded.location,
  phone=excluded.phone,whatsapp=excluded.whatsapp,email=excluded.email,
  published_at=excluded.published_at,created_at=excluded.created_at,
  opening_hours=excluded.opening_hours,warranty_note=excluded.warranty_note,
  pickup_note=excluded.pickup_note;

drop view if exists public.shop_rating_summary;
drop view if exists public.shop_storefront;

create view public.shop_storefront
  with (security_invoker=true,security_barrier=true) as
select id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  published_at,created_at,opening_hours,warranty_note,pickup_note
from doorstep_private.shop_public_directory;
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;

drop view if exists public.shop_owner_details;

create view public.shop_owner_details
  with (security_barrier=true) as
select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,s.location,
  s.status,s.approval_status,s.phone,s.whatsapp,s.email,s.show_phone,s.show_whatsapp,s.show_email,
  s.reviewed_at,s.reviewed_by,s.published_at,s.created_at,
  s.opening_hours,s.warranty_note,s.pickup_note
from public.shops s
where s.owner_id=(select auth.uid()) or (select doorstep_private.is_admin());
revoke all on public.shop_owner_details from public,anon,authenticated;
grant select on public.shop_owner_details to authenticated;

drop view if exists public.product_storefront;

create view public.product_storefront with (security_barrier=true) as
select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
  p.created_at,p.updated_at,p.unit,p.brand
from public.products p
join public.shops s on s.id=p.shop_id
where (p.status='active' and s.status='published' and s.approval_status='approved')
   or s.owner_id=auth.uid();
revoke all on public.product_storefront from public,anon,authenticated;
grant select on public.product_storefront to anon,authenticated;

revoke all on public.shops from public,anon,authenticated;
grant select(id) on public.shops to authenticated;
grant insert(owner_id,name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email,opening_hours,warranty_note,pickup_note)
  on public.shops to authenticated;
grant update(name,slug,story,tagline,logo_url,cover_url,location,phone,whatsapp,email,
  show_phone,show_whatsapp,show_email,opening_hours,warranty_note,pickup_note)
  on public.shops to authenticated;
grant delete on public.shops to authenticated;

revoke all on public.products from public,anon,authenticated;
grant select(id,shop_id,category_id,title,description,price_mwk,stock,status,created_at,updated_at,unit,brand)
  on public.products to anon,authenticated;
grant insert(shop_id,category_id,title,description,price_mwk,stock,status,unit,brand)
  on public.products to authenticated;
grant update(category_id,title,description,price_mwk,stock,status,unit,brand)
  on public.products to authenticated;

commit;
