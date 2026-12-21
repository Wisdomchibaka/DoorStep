-- LOCAL DEVELOPMENT ONLY. Synthetic accounts have no passwords or login credentials.
-- Repeated runs preserve existing fixtures; never include this seed in a production push.
insert into auth.users(id,email,aud,role,raw_user_meta_data,created_at,updated_at) values
 ('10000000-0000-4000-8000-000000000001','seller1@example.invalid','authenticated','authenticated','{"full_name":"Chilungamo Maker"}',now(),now()),
 ('10000000-0000-4000-8000-000000000002','seller2@example.invalid','authenticated','authenticated','{"full_name":"Lake Textile Maker"}',now(),now()),
 ('10000000-0000-4000-8000-000000000003','buyer@example.invalid','authenticated','authenticated','{"full_name":"Emanuel Mwase"}',now(),now()),
 ('10000000-0000-4000-8000-000000000004','driver@example.invalid','authenticated','authenticated','{"full_name":"Lumbani Phiri"}',now(),now()),
 ('10000000-0000-4000-8000-000000000005','checker@example.invalid','authenticated','authenticated','{"full_name":"Demo Checker"}',now(),now())
on conflict(id) do nothing;
-- Also support environments where the signup trigger was installed after the users.
insert into public.profiles(id,full_name,home_area,is_verified)
select id,coalesce(raw_user_meta_data->>'full_name','Demo member'),'Rumphi',true
from auth.users where id in (
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
 '10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004',
 '10000000-0000-4000-8000-000000000005') on conflict(id) do nothing;
update public.profiles set is_verified=true,home_area='Rumphi'
where id in ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
 '10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004',
 '10000000-0000-4000-8000-000000000005');
insert into public.shops(id,owner_id,name,slug,story,location,status,approval_status) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Chilungamo Crafts','chilungamo-crafts','Handwoven crafts from Rumphi.','Rumphi','published','approved'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Lake Textiles','lake-textiles','Chitenje fabrics and clothing.','Mzuzu','published','approved')
on conflict(id) do nothing;
insert into public.shop_staff(shop_id,user_id)
values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005') on conflict do nothing;
insert into public.categories(id,shop_id,name,sort_order) values
 ('21000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Woven crafts',0),
 ('21000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Chitenje',0)
on conflict(id) do nothing;
insert into public.products(id,shop_id,category_id,title,price_mwk,stock,status)
select ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 case when n<=6 then '20000000-0000-4000-8000-000000000001'::uuid else '20000000-0000-4000-8000-000000000002'::uuid end,
 case when n<=6 then '21000000-0000-4000-8000-000000000001'::uuid else '21000000-0000-4000-8000-000000000002'::uuid end,
 title,price,20,'active'
from (values
 (1,'Woven Basket',12500::bigint),(2,'Cane Chair',85000),(3,'Woven Fruit Bowl',4500),
 (4,'Wood Carving',9000),(5,'Bamboo Tray',6500),(6,'Woven Picnic Bag',12500),
 (7,'Chitenje Shirt',8000),(8,'Chitenje Fabric',6500),(9,'Cotton Wrap',6000),
 (10,'Printed Skirt',11000),(11,'Fabric Tote',5000),(12,'Chitenje Dress',18000)
) x(n,title,price) on conflict(id) do nothing;
insert into public.promotions(id,shop_id,product_id,title,discount_pct,starts_at,ends_at,is_active)
values('31000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',
 '30000000-0000-4000-8000-000000000007','Chitenje week',10,now(),now()+interval '7 days',true)
on conflict(id) do nothing;
insert into public.vehicles(id,owner_id,vehicle_type,plate,capacity,capacity_note)
select ('40000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 '10000000-0000-4000-8000-000000000004',typ::public.vehicle_type,plate,capacity,note
from (values (1,'kabaza','MC 124',1,'One passenger'),(2,'kabaza','MC 102',1,'One passenger'),
 (3,'car','MZ 8821',5,'Probox'),(4,'truck_2t','RU 2002',2,'2-ton cargo'),
 (5,'truck_3t','LL 4092',3,'3-ton cargo')) x(n,typ,plate,capacity,note)
on conflict(id) do nothing;
insert into public.listings(id,vehicle_id,vehicle_type,listing_mode,origin_rank,destination,departure_at,price_mwk,status)
select ('41000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('40000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,typ::public.vehicle_type,
 mode::public.listing_mode,origin,dest,case when mode='scheduled' then now()+interval '7 days' else null end,price,'active'
from (values (1,'kabaza','standing_rank','Rumphi Boma Stage','Rumphi',1000::bigint),
 (2,'kabaza','standing_rank','UNILIA Gate','Ekwendeni',800),
 (3,'car','scheduled','Rumphi','Mzuzu',4500),(4,'truck_2t','standing_rank','Rumphi Rank','On request',30000),
 (5,'truck_3t','standing_rank','Mzuzu Market','On request',45000)) x(n,typ,mode,origin,dest,price)
on conflict(id) do nothing;
insert into public.orders(id,buyer_id,shop_id,subtotal_mwk,status,payment_method,address,checkout_key)
values('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
 '20000000-0000-4000-8000-000000000001',12500,'packed','pay_on_delivery',
 '{"address":"Rumphi Boma pickup","area":"Rumphi"}','51000000-0000-4000-8000-000000000001')
on conflict(id) do nothing;
insert into public.order_items(id,order_id,product_id,product_title,qty,unit_price_mwk)
values('51000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001','Woven Basket',1,12500) on conflict(id) do nothing;
insert into public.shipments(id,order_id,courier_name,tracking_no,receipt_path,receipt_amount_mwk,assigned_checker_id,uploaded_by)
values('52000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',
 'AXA Coach Service','MZ-LL-9920','10000000-0000-4000-8000-000000000001/seed-receipt.png',4500,
 '10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001')
on conflict(id) do nothing;
insert into public.jobs(id,customer_id,driver_id,vehicle_id,vehicle_type,listing_id,price_mwk)
values('53000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',
 '10000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000003','car',
 '41000000-0000-4000-8000-000000000003',4500) on conflict(id) do nothing;
