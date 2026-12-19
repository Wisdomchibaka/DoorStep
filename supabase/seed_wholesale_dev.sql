-- Development preview only. Do not run on production.
-- The example account has no password or sign-in credentials.
insert into auth.users(id,email,aud,role,raw_user_meta_data,created_at,updated_at)
values('61000000-0000-4000-8000-000000000001','wholesale-demo@example.invalid','authenticated','authenticated',
 '{"full_name":"Wholesale Demo"}',now(),now()) on conflict(id) do nothing;
insert into public.profiles(id,full_name,home_area)
values('61000000-0000-4000-8000-000000000001','Wholesale Demo','Lilongwe') on conflict(id) do nothing;
insert into public.shops(id,owner_id,name,slug,location,story,shop_type,status)
values('62000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000001',
 'Demo Wholesale Malawi','demo-wholesale-malawi','Lilongwe','Sample wholesale catalog for the development preview.','wholesale','published')
on conflict(id) do nothing;
insert into public.categories(id,shop_id,name)
values('63000000-0000-4000-8000-000000000001','62000000-0000-4000-8000-000000000001','Produce') on conflict(id) do nothing;
insert into public.products(id,shop_id,category_id,title,description,price_mwk,stock,status,unit,min_order_qty,allow_resale,min_resale_price_mwk)
values
 ('64000000-0000-4000-8000-000000000001','62000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',
  'Maize bag (demo)','Sample wholesale listing for a bag of maize.',25000,120,'active','bag',5,true,27000),
 ('64000000-0000-4000-8000-000000000002','62000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000001',
  'Beans bag (demo)','Sample wholesale listing for a bag of beans.',35000,80,'active','bag',3,true,38000)
on conflict(id) do nothing;
insert into public.product_price_tiers(id,product_id,min_qty,price_mwk)
values('65000000-0000-4000-8000-000000000001','64000000-0000-4000-8000-000000000001',20,23000),
 ('65000000-0000-4000-8000-000000000002','64000000-0000-4000-8000-000000000002',10,32000)
on conflict(id) do nothing;
