-- Keep the existing auth.users trigger and extend the profile projection for Google OAuth.
grant update(phone_whatsapp) on public.profiles to authenticated;
create or replace function doorstep_private.profile_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,full_name,phone_whatsapp,avatar_url)
 values(
   new.id,
   coalesce(nullif(left(new.raw_user_meta_data->>'full_name',120),''),nullif(left(new.raw_user_meta_data->>'name',120),''),'Doorstep member'),
   new.phone,
   nullif(left(coalesce(new.raw_user_meta_data->>'avatar_url',new.raw_user_meta_data->>'picture'),2048),'')
 )
 on conflict(id) do nothing;
 return new;
end $$;
