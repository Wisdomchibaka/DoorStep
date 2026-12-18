-- Public media uses per-user folders. Receipts remain private and immutable after upload.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('shop-media','shop-media',true,150000,array['image/jpeg','image/webp','image/png']),
 ('product-photos','product-photos',true,150000,array['image/jpeg','image/webp','image/png']),
 ('vehicle-photos','vehicle-photos',true,150000,array['image/jpeg','image/webp','image/png']),
 ('avatars','avatars',true,150000,array['image/jpeg','image/webp','image/png']),
 ('receipts','receipts',false,150000,array['image/jpeg','image/webp','image/png'])
on conflict(id) do nothing;
create or replace function doorstep_private.receipt_access(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
 select (select auth.uid()) is not null and
 (split_part(p_name,'/',1)=(select auth.uid())::text or exists
 (select 1 from public.shipments s where s.receipt_path=p_name and doorstep_private.order_access(s.order_id)))
$$;
revoke all on function doorstep_private.receipt_access(text) from public,anon;
grant execute on function doorstep_private.receipt_access(text) to authenticated,service_role;
drop policy if exists doorstep_media_read on storage.objects;
create policy doorstep_media_read on storage.objects for select to anon,authenticated
 using(bucket_id in ('shop-media','product-photos','vehicle-photos','avatars'));
drop policy if exists doorstep_media_insert on storage.objects;
create policy doorstep_media_insert on storage.objects for insert to authenticated
 with check(bucket_id in ('shop-media','product-photos','vehicle-photos','avatars','receipts')
 and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists doorstep_media_update on storage.objects;
create policy doorstep_media_update on storage.objects for update to authenticated
 using(bucket_id in ('shop-media','product-photos','vehicle-photos','avatars')
 and (storage.foldername(name))[1]=(select auth.uid())::text)
 with check(bucket_id in ('shop-media','product-photos','vehicle-photos','avatars')
 and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists doorstep_media_delete on storage.objects;
create policy doorstep_media_delete on storage.objects for delete to authenticated
 using(bucket_id in ('shop-media','product-photos','vehicle-photos','avatars')
 and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists doorstep_receipt_read on storage.objects;
create policy doorstep_receipt_read on storage.objects for select to authenticated
 using(bucket_id='receipts' and doorstep_private.receipt_access(name));

-- Publish only workflow tables. RLS remains responsible for subscriber visibility.
do $$ declare t text; begin
 if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
  foreach t in array array['orders','shipments','listings','requests'] loop
   if not exists(select 1 from pg_catalog.pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
    execute format('alter publication supabase_realtime add table public.%I',t);
   end if;
  end loop;
 end if;
end $$;
