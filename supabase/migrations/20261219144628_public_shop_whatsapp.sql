-- Published shops expose their WhatsApp contact so visitors can message the owner.
-- Backfill missing shop contacts from the owner's required profile WhatsApp number.
update public.shops s
set whatsapp = coalesce(nullif(btrim(s.whatsapp), ''), nullif(btrim(p.phone_whatsapp), '')),
    show_whatsapp = true,
    updated_at = now()
from public.profiles p
where p.id = s.owner_id
  and coalesce(nullif(btrim(s.whatsapp), ''), nullif(btrim(p.phone_whatsapp), '')) is not null
  and (nullif(btrim(s.whatsapp), '') is null or not s.show_whatsapp);

create or replace view public.shop_storefront with (security_barrier=true) as
 select s.id,s.owner_id,s.name,s.slug,s.story,s.tagline,s.logo_url,s.cover_url,s.location,
  s.shop_type,s.status,s.published_at,s.created_at,
  case when auth.uid()=s.owner_id or s.show_phone then s.phone else null end as phone,
  s.whatsapp as whatsapp,
  case when auth.uid()=s.owner_id or s.show_email then s.email else null end as email,
  s.show_phone,s.show_whatsapp,s.show_email,s.sourcing_note
 from public.shops s
 where s.status='published' or s.owner_id=auth.uid();
revoke all on public.shop_storefront from public,anon,authenticated;
grant select on public.shop_storefront to anon,authenticated;
