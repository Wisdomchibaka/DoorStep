-- Initial production warehouse setup. The operator confirmed the existing shop owner.
-- Stop if there is more than one distinct shop owner so ownership can be selected explicitly.
do $$
declare
  warehouse_owner uuid;
  owner_count integer;
begin
  select count(distinct owner_id) into owner_count from public.shops;
  if owner_count <> 1 then
    raise exception 'Select the warehouse owner explicitly before running this setup.';
  end if;
  select distinct owner_id into warehouse_owner from public.shops;

  insert into public.shops (owner_id,name,slug,location,story,tagline,shop_type,status,published_at)
  values (warehouse_owner,'Doorstep Warehouse','doorstep-warehouse','Malawi',
    'Doorstep’s wholesale supply for people starting or growing a shop.',
    'Wholesale supplies for your business','wholesale','published',now())
  on conflict (slug) do nothing;

  insert into public.categories (shop_id,name,sort_order)
  select id,'General supplies',0 from public.shops
  where slug='doorstep-warehouse' and owner_id=warehouse_owner
  on conflict (shop_id,name) do nothing;
end $$;
