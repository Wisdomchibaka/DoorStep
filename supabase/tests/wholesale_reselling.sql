-- Functional smoke check. Run against a local or development database as postgres.
-- All fixtures and orders are rolled back.
begin;
do $$
declare supplier_user uuid:=gen_random_uuid(); reseller_user uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid();
 supplier_shop uuid; retail_shop uuid; source uuid; listing uuid; customer_order uuid; supplier_order uuid; second_order uuid;
begin
 insert into auth.users(id,email,raw_user_meta_data) values
  (supplier_user,supplier_user::text||'@example.invalid','{}'),
  (reseller_user,reseller_user::text||'@example.invalid','{}'),
  (buyer,buyer::text||'@example.invalid','{}');
 insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
  values(supplier_user,'Test supplier','supplier-'||supplier_user,'Lilongwe','wholesale','published','approved') returning id into supplier_shop;
 insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
  values(reseller_user,'Test retailer','retailer-'||reseller_user,'Blantyre','retail','published','approved') returning id into retail_shop;
 insert into public.products(shop_id,title,price_mwk,stock,status,unit,min_order_qty,allow_resale,min_resale_price_mwk)
  values(supplier_shop,'Maize',100,50,'active','bag',5,true,120) returning id into source;
 insert into public.product_price_tiers(product_id,min_qty,price_mwk) values(source,10,90);
 if public.product_price_tier(source,100,10)<>90 then raise exception 'Bulk price was not applied'; end if;

 perform set_config('request.jwt.claim.sub',reseller_user::text,true);
 listing:=public.create_resale_listing(source,retail_shop,150,30,'order_on_request',false,'[]','[]');
 if (select status from public.products where id=listing)<>'draft' then raise exception 'Listing was not saved as draft'; end if;
 perform public.publish_resale_listing(listing);
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 insert into public.cart_items(user_id,product_id,qty) values(buyer,listing,2);
 customer_order:=public.place_order(retail_shop,'{"address":"Blantyre"}','pay_on_delivery',gen_random_uuid());
 select id into strict supplier_order from public.orders where parent_order_id=customer_order;
 if (select supplier_acceptance from public.orders where id=customer_order)<>'pending' or
  (select subtotal_mwk from public.orders where id=supplier_order)<>500 or
  (select stock from public.products where id=source)<>45 then raise exception 'Linked wholesale order was not reserved correctly'; end if;

 perform set_config('request.jwt.claim.sub',supplier_user::text,true);
 perform public.respond_to_supplier_order(supplier_order,true);
 if (select supplier_acceptance from public.orders where id=customer_order)<>'accepted' or
  (select stock from public.products where id=listing)<>31 then raise exception 'Acceptance did not release the order and excess stock'; end if;

 perform set_config('request.jwt.claim.sub',buyer::text,true);
 insert into public.cart_items(user_id,product_id,qty) values(buyer,listing,3);
 second_order:=public.place_order(retail_shop,'{"address":"Blantyre"}','pay_on_delivery',gen_random_uuid());
 select id into strict supplier_order from public.orders where parent_order_id=second_order;
 perform set_config('request.jwt.claim.sub',supplier_user::text,true);
 perform public.respond_to_supplier_order(supplier_order,false);
 if (select status from public.orders where id=second_order)<>'cancelled' or
  (select stock from public.products where id=source)<>45 or
  (select stock from public.products where id=listing)<>31 then raise exception 'Rejection did not restore stock'; end if;
 update public.products set allow_resale=false where id=source;
 if not (select resale_paused from public.products where id=listing) then raise exception 'Revoking resale did not pause the listing'; end if;
end $$;
rollback;
