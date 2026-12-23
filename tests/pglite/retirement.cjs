const assert=require('assert');

const ids={
  owner:'61000000-0000-4000-8000-000000000001',
  buyer:'61000000-0000-4000-8000-000000000002',
  wholesaleShop:'62000000-0000-4000-8000-000000000001',
  retailShop:'62000000-0000-4000-8000-000000000002',
  wholesaleProduct:'63000000-0000-4000-8000-000000000001',
  resaleProduct:'63000000-0000-4000-8000-000000000002',
  supplierOrder:'64000000-0000-4000-8000-000000000001',
  retailOrder:'64000000-0000-4000-8000-000000000002',
  sku:'65000000-0000-4000-8000-000000000001',
  listing:'65000000-0000-4000-8000-000000000002'
};

async function setup(db){
  await db.query(
    "insert into auth.users(id,email,aud,role,raw_user_meta_data,created_at,updated_at) values " +
    "($1,'retirement-owner@example.invalid','authenticated','authenticated','{\"full_name\":\"Retirement fixture owner\"}',now(),now())," +
    "($2,'retirement-buyer@example.invalid','authenticated','authenticated','{\"full_name\":\"Retirement fixture buyer\"}',now(),now())",
    [ids.owner,ids.buyer]
  );
  // Seed the pre-retirement state without invoking the legacy directory trigger;
  // the retirement migration replaces that trigger and rebuilds the directory.
  await db.exec("drop trigger if exists sync_shop_public_directory on public.shops");
  await db.query(
    "insert into public.shops(id,owner_id,name,slug,location,shop_type,status,approval_status,logo_url) " +
    "values ($1,$3,'Fixture wholesale shop','fixture-wholesale','Lilongwe','wholesale','published','approved', " +
    "'https://fixture.supabase.co/storage/v1/object/public/shop-media/retirement/logo.png')," +
    "($2,$3,'Fixture retail shop','fixture-retail','Lilongwe','retail','published','approved',null)",
    [ids.wholesaleShop,ids.retailShop,ids.owner]
  );
  await db.query(
    "insert into public.products(id,shop_id,title,price_mwk,stock,status,unit,min_order_qty,allow_resale) " +
    "values ($1,$2,'Wholesale fixture',1000,20,'active','item',2,true)",
    [ids.wholesaleProduct,ids.wholesaleShop]
  );
  await db.query(
    "insert into public.products(id,shop_id,title,price_mwk,stock,status,unit,min_order_qty,source_product_id,source_shop_id) " +
    "values ($1,$2,'Resale fixture',1200,5,'active','item',1,$3,$4)",
    [ids.resaleProduct,ids.retailShop,ids.wholesaleProduct,ids.wholesaleShop]
  );
  await db.query(
    "insert into public.orders(id,buyer_id,shop_id,subtotal_mwk,payment_method,address,order_kind) " +
    "values ($1,$2,$3,1000,'pay_on_delivery','{\"address\":\"Fixture\"}','supplier')",
    [ids.supplierOrder,ids.buyer,ids.wholesaleShop]
  );
  await db.query(
    "insert into public.orders(id,buyer_id,shop_id,subtotal_mwk,payment_method,address) " +
    "values ($1,$2,$3,1200,'pay_on_delivery','{\"address\":\"Fixture\"}')",
    [ids.retailOrder,ids.buyer,ids.retailShop]
  );
  await db.query(
    "insert into public.order_items(order_id,product_id,product_title,qty,unit_price_mwk) " +
    "values ($1,$2,'Wholesale fixture',1,1000),($3,$4,'Resale fixture',1,1200)",
    [ids.supplierOrder,ids.wholesaleProduct,ids.retailOrder,ids.resaleProduct]
  );
  await db.query(
    "insert into public.payments(user_id,purpose,amount_mwk,shop_id,order_id) " +
    "values ($1,'order',1000,$2,$3)",
    [ids.buyer,ids.wholesaleShop,ids.supplierOrder]
  );
  await db.query(
    "insert into public.market_skus(id,product_id,title,base_unit) values ($1,$2,'Fixture SKU','item')",
    [ids.sku,ids.wholesaleProduct]
  );
  await db.query(
    "insert into public.market_listings(listing_id,product_id,shop_id,sku_id,retail_price_mwk) " +
    "values ($1,$2,$3,$4,1500)",
    [ids.listing,ids.resaleProduct,ids.retailShop,ids.sku]
  );
  await db.query(
    "insert into public.cart_items(user_id,product_id,market_listing_id,qty) values ($1,$2,$3,1)",
    [ids.buyer,ids.resaleProduct,ids.listing]
  );
}

async function verify(db){
  const count=async(sql,params=[])=>Number((await db.query(sql,params)).rows[0].n);
  assert.equal(await count("select count(*) n from public.shops where id=$1",[ids.wholesaleShop]),0);
  assert.equal(await count("select count(*) n from public.products where id in ($1,$2)",[ids.wholesaleProduct,ids.resaleProduct]),0);
  assert.equal(await count("select count(*) n from public.orders where id=$1",[ids.supplierOrder]),0);
  assert.equal(await count("select count(*) n from public.orders where id=$1",[ids.retailOrder]),1);
  assert.equal(await count("select count(*) n from public.order_items where order_id=$1 and product_id is null and product_title='Resale fixture'",[ids.retailOrder]),1);
  assert.equal(await count("select count(*) n from public.payments where order_id=$1",[ids.supplierOrder]),0);
  assert.equal(await count("select count(*) n from public.cart_items where product_id=$1",[ids.resaleProduct]),0);
  for(const name of ['market_skus','market_offers','market_listings','market_balances','market_movements','market_purchases','market_sales','market_journal_entries','product_price_tiers']){
    assert.equal(await count("select count(*) n from information_schema.tables where table_schema='public' and table_name=$1",[name]),0,name+' still exists');
  }
  for(const [table,column] of [['shops','shop_type'],['products','allow_resale'],['products','source_product_id'],['products','min_order_qty'],['orders','order_kind'],['order_items','resale_order_item_id'],['cart_items','market_listing_id']]){
    assert.equal(await count("select count(*) n from information_schema.columns where table_schema='public' and table_name=$1 and column_name=$2",[table,column]),0,table+'.'+column+' still exists');
  }
}

module.exports={setup,verify};
