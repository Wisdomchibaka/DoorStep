-- Stage D shared Product, wholesale stock and retail sale scenario.
begin;
do $$
declare
  supplier_user uuid:=gen_random_uuid();
  second_supplier_user uuid:=gen_random_uuid();
  retail_user uuid:=gen_random_uuid();
  second_retail_user uuid:=gen_random_uuid();
  customer_user uuid:=gen_random_uuid();
  non_retail_user uuid:=gen_random_uuid();
  supplier_shop uuid;
  second_supplier_shop uuid;
  retail_shop uuid;
  second_retail_shop uuid;
  non_retail_shop uuid;
  offer uuid:=gen_random_uuid();
  second_offer uuid:=gen_random_uuid();
  second_store_offer uuid:=gen_random_uuid();
  purchase uuid;
  second_purchase uuid;
  second_store_purchase uuid;
  shipment uuid;
  second_shipment uuid;
  second_store_shipment uuid;
  sku uuid;
  product uuid;
  listing uuid;
  second_listing uuid;
  sale uuid;
  item uuid;
  product_count integer;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (supplier_user,supplier_user::text||'@example.invalid','{}'),
    (second_supplier_user,second_supplier_user::text||'@example.invalid','{}'),
    (retail_user,retail_user::text||'@example.invalid','{}'),
    (second_retail_user,second_retail_user::text||'@example.invalid','{}'),
    (customer_user,customer_user::text||'@example.invalid','{}'),
    (non_retail_user,non_retail_user::text||'@example.invalid','{}');
  insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
    values(supplier_user,'Oil Supplier','stage-d-oil-supplier-'||supplier_user,'Lilongwe','wholesale','published','approved')
    returning id into supplier_shop;
  insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
    values(second_supplier_user,'Second Oil Supplier','stage-d-second-supplier-'||second_supplier_user,'Mzuzu','wholesale','published','approved')
    returning id into second_supplier_shop;
  insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
    values(retail_user,'First Retail Shop','stage-d-retail-'||retail_user,'Blantyre','retail','published','approved')
    returning id into retail_shop;
  insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
    values(second_retail_user,'Second Retail Shop','stage-d-second-retail-'||second_retail_user,'Lilongwe','retail','published','approved')
    returning id into second_retail_shop;
  insert into public.shops(owner_id,name,slug,location,shop_type,status,approval_status)
    values(non_retail_user,'Non-retail Shop','stage-d-nonretail-'||non_retail_user,'Zomba','wholesale','published','approved')
    returning id into non_retail_shop;

  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claim.sub',supplier_user::text,true);
  offer:=public.market_create_offer(supplier_shop,null,'Cooking oil','bottle','Sunflower cooking oil',
    null,'carton',20,1,100000,5,'[]'::jsonb,offer,0,array['https://example.test/oil.jpg']);
  select sku_id,product_id into sku,product from public.market_offers where id=offer;
  select count(*) into product_count from public.products;
  if (select count(*) from public.product_photos where product_id=product)<>1 then
    raise exception 'Product photo was not attached to its shared Product';
  end if;

  perform set_config('request.jwt.claim.sub',second_supplier_user::text,true);
  second_offer:=public.market_create_offer(second_supplier_shop,sku,'Cooking oil','bottle','Ignored duplicate description',
    null,'carton',20,1,100000,1,'[]'::jsonb,second_offer,0,'{}');
  if (select product_id from public.market_offers where id=second_offer)<>product
     or (select count(*) from public.products)<>product_count then
    raise exception 'A second supplier duplicated the shared Product identity';
  end if;

  perform set_config('request.jwt.claim.sub',retail_user::text,true);
  purchase:=public.market_place_purchase(retail_shop,offer,2,gen_random_uuid(),100000,0);
  perform public.market_purchase_payment(purchase,'paid',200000,'mock-payment',gen_random_uuid());
  shipment:=public.market_dispatch(purchase,2,gen_random_uuid(),'Mock carrier','OIL-40');
  perform public.market_receive(shipment,40,0,gen_random_uuid());
  if (select on_hand from public.market_balances where shop_id=retail_shop and sku_id=sku)<>40 then
    raise exception 'Receiving two cartons did not add 40 units';
  end if;
  listing:=public.market_add_listing(retail_shop,sku,6000);
  if (select product_id from public.market_listings where listing_id=listing)<>product
     or (select count(*) from public.products)<>product_count then
    raise exception 'Retail listing did not reuse the supplier Product row';
  end if;
  update public.market_listings set retail_description='Our cooking oil' where listing_id=listing;

  perform set_config('request.jwt.claim.sub',customer_user::text,true);
  insert into public.cart_items(user_id,product_id,market_listing_id,qty)
    values(customer_user,product,listing,2);
  sale:=public.market_place_sale(retail_shop,customer_user,'{"address":"Blantyre"}'::jsonb,gen_random_uuid(),12000);
  if (select on_hand-reserved from public.market_balances where shop_id=retail_shop and sku_id=sku)<>38 then
    raise exception 'Retail sale did not reserve exactly two units';
  end if;
  select order_item_id into item from public.market_sale_lines where order_id=sale;
  if (select listing_id from public.market_sale_lines where order_item_id=item)<>listing then
    raise exception 'Retail sale lost its listing traceability';
  end if;
  perform set_config('request.jwt.claim.sub',retail_user::text,true);
  perform public.market_fulfil_sale(sale);
  if (select on_hand from public.market_balances where shop_id=retail_shop and sku_id=sku)<>38 then
    raise exception 'Sale fulfilment did not leave 38 bottles';
  end if;
  if (select sum(cost_mwk) from public.market_lot_allocations a
      join public.order_items i on i.id=a.order_item_id where i.order_id=sale)<>10000 then
    raise exception 'Sale cost was not MWK 10,000';
  end if;
  if (select price_mwk from public.market_offers where id=offer)<>100000
     or (select retail_price_mwk from public.market_listings where listing_id=listing)<>6000 then
    raise exception 'Supplier wholesale price and retailer price are not separate';
  end if;
  if (select stock from public.products where id=product)<>0 then
    raise exception 'Retail stock changes mutated the shared Product stock';
  end if;

  -- A second shop receives the same Product identity and gets its own listing.
  perform set_config('request.jwt.claim.sub',second_retail_user::text,true);
  second_store_offer:=public.market_create_offer(second_supplier_shop,sku,'Cooking oil','bottle','',
    null,'carton',20,1,100000,1,'[]'::jsonb,second_store_offer,0,'{}');
  second_store_purchase:=public.market_place_purchase(second_retail_shop,second_store_offer,1,gen_random_uuid(),100000,0);
  perform public.market_purchase_payment(second_store_purchase,'paid',100000,'mock-payment-two',gen_random_uuid());
  second_store_shipment:=public.market_dispatch(second_store_purchase,1,gen_random_uuid(),'Mock carrier','OIL-20');
  perform public.market_receive(second_store_shipment,20,0,gen_random_uuid());
  second_listing:=public.market_add_listing(second_retail_shop,sku,6100);
  if (select product_id from public.market_listings where listing_id=second_listing)<>product
     or second_listing=listing then raise exception 'Shops did not receive independent listings of one Product'; end if;

end $$;
set local role authenticated;
set local role service_role;
select set_config('request.jwt.claim.sub',(
  select owner_id::text from public.shops where name='First Retail Shop'
),true);
set local role authenticated;
do $$
declare v_offer uuid;
begin
  select id into v_offer from public.market_offers limit 1;
  if v_offer is null then raise exception 'Retail-shop owner could not read an active offer'; end if;
  if not exists(select 1 from public.market_offers where id=v_offer) then
    raise exception 'Retail-shop owner could not read an active offer';
  end if;
  if not exists(select 1 from public.market_offer_availability where offer_id=v_offer and available_packs=3) then
    raise exception 'Retail-shop owner could not read available supplier stock';
  end if;
end $$;
set local role service_role;
select set_config('request.jwt.claim.sub',(
  select owner_id::text from public.shops where name='Non-retail Shop'
),true);
set local role authenticated;
do $$
begin
  if exists(select 1 from public.market_offers) then
    raise exception 'Non-retail account could read a wholesale price';
  end if;
  if exists(select 1 from public.market_balances b join public.shops s on s.id=b.shop_id where s.name='Oil Supplier') then
    raise exception 'Non-retail account could read supplier stock';
  end if;
end $$;
reset role;
rollback;
