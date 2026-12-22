-- Make every owner-published shop discoverable immediately, with verification
-- remaining a separate trust label. Public contact fields stay masked according
-- to each shop's existing show_* settings.
create or replace function doorstep_private.sync_shop_public_directory()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    delete from doorstep_private.shop_public_directory where id = old.id;
    return old;
  end if;

  if new.status = 'published' then
    insert into doorstep_private.shop_public_directory(
      id, name, slug, story, tagline, logo_url, cover_url, location,
      phone, whatsapp, email, published_at, created_at
    ) values (
      new.id, new.name, new.slug, new.story, new.tagline, new.logo_url,
      new.cover_url, new.location,
      case when new.show_phone then new.phone end,
      case when new.show_whatsapp then new.whatsapp end,
      case when new.show_email then new.email end,
      new.published_at, new.created_at
    )
    on conflict (id) do update set
      name = excluded.name,
      slug = excluded.slug,
      story = excluded.story,
      tagline = excluded.tagline,
      logo_url = excluded.logo_url,
      cover_url = excluded.cover_url,
      location = excluded.location,
      phone = excluded.phone,
      whatsapp = excluded.whatsapp,
      email = excluded.email,
      published_at = excluded.published_at,
      created_at = excluded.created_at;
  else
    delete from doorstep_private.shop_public_directory where id = new.id;
  end if;

  return new;
end
$function$;

-- Populate the safe public projection for shops already published while pending.
insert into doorstep_private.shop_public_directory(
  id, name, slug, story, tagline, logo_url, cover_url, location,
  phone, whatsapp, email, published_at, created_at
)
select
  s.id, s.name, s.slug, s.story, s.tagline, s.logo_url, s.cover_url, s.location,
  case when s.show_phone then s.phone end,
  case when s.show_whatsapp then s.whatsapp end,
  case when s.show_email then s.email end,
  s.published_at, s.created_at
from public.shops s
where s.status = 'published'
on conflict (id) do update set
  name = excluded.name,
  slug = excluded.slug,
  story = excluded.story,
  tagline = excluded.tagline,
  logo_url = excluded.logo_url,
  cover_url = excluded.cover_url,
  location = excluded.location,
  phone = excluded.phone,
  whatsapp = excluded.whatsapp,
  email = excluded.email,
  published_at = excluded.published_at,
  created_at = excluded.created_at;

