const assert=require('assert');

module.exports=async function test(db){
 const shop='20000000-0000-4000-8000-000000000001';
 const seller='10000000-0000-4000-8000-000000000001';
 const buyer='10000000-0000-4000-8000-000000000003';
 const role=async(name,user)=>{
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.exec('set role '+name);
 };
 const rejected=async(query,code)=>{
  await assert.rejects(query,error=>error.code===code);
 };

 await db.exec('reset role');
 await db.query(
  "insert into public.product_reviews(order_item_id,product_id,buyer_id,rating,comment) values($1,$2,$3,5,'Beautifully made') on conflict(order_item_id) do nothing",
  ['51000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001',buyer]
 );
 await db.exec('reset role');
 await db.exec('set role anon');
 const page=await db.query(
  "select id,total_count from public.shop_catalog_page($1,null,null,null,false,false,null,null,'newest',2,0)",
  [shop]
 );
 assert.equal(page.rows.length,2,'catalog page size was not applied');
 assert.equal(Number(page.rows[0].total_count),6,'catalog count should cover the full result set');
 const nextPage=await db.query(
  "select id,total_count from public.shop_catalog_page($1,null,null,null,false,false,null,null,'newest',2,2)",
  [shop]
 );
 assert.equal(nextPage.rows.length,2,'catalog page offset was not applied');
 assert.equal(Number(nextPage.rows[0].total_count),6);
 assert(!page.rows.some(row=>nextPage.rows.some(next=>next.id===row.id)),'catalog pages should not repeat products');
 const rating=await db.query(
  'select average_rating,review_count from public.product_rating_summary where product_id=$1',
  ['30000000-0000-4000-8000-000000000001']
 );
 assert.equal(Number(rating.rows[0].average_rating),5);
 assert.equal(Number(rating.rows[0].review_count),1);

 await role('authenticated',seller);
 const created=await db.query(
  "insert into public.products(shop_id,title,price_mwk,stock,status) values($1,'Inventory test product',1200,5,'draft') returning id",
  [shop]
 );
 const product=created.rows[0].id;
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,product,'active']);
 await db.query('select public.set_shop_product_stock($1,$2,null,$3)',[shop,product,5]);
 await rejected(db.query('update public.products set stock=6 where id=$1',[product]),'42501');
 await rejected(db.query("update public.products set status='archived' where id=$1",[product]),'42501');
 await rejected(
  db.query('select public.set_shop_product_stock($1,$2,null,$3)',[
   '20000000-0000-4000-8000-000000000002',product,6
  ]),
  '42501'
 );

 await role('authenticated',buyer);
 await db.query(
  'insert into public.cart_items(user_id,product_id,qty) values($1,$2,3)',
  [buyer,product]
 );
 await role('authenticated',seller);
 await rejected(
  db.query('select public.set_shop_product_stock($1,$2,null,$3)',[shop,product,2]),
  '23514'
 );
 await rejected(
  db.query('select public.set_shop_product_status($1,$2,$3)',[shop,product,'archived']),
  '23514'
 );
 await db.query('select public.set_shop_product_stock($1,$2,null,$3)',[shop,product,4]);

 await role('authenticated',buyer);
 await db.query('delete from public.cart_items where user_id=$1 and product_id=$2',[buyer,product]);
 await role('authenticated',seller);
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,product,'archived']);
 const archived=await db.query(
  'select status from public.shop_owner_product_management where id=$1',[product]
 );
 assert.equal(archived.rows[0].status,'archived');
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,product,'active']);

 await role('authenticated',buyer);
 const privateRows=await db.query(
  'select id from public.shop_owner_product_management where id=$1',[product]
 );
 assert.equal(privateRows.rows.length,0,'another user must not see the seller management view');
 await rejected(db.query('select reserved_stock from public.products where id=$1',[product]),'42501');

 await role('authenticated',seller);
 const variantProduct=await db.query(
  "insert into public.products(shop_id,title,price_mwk,stock,status) values($1,'Variant inventory fixture',100,0,'draft') returning id",
  [shop]
 );
 const variantId=(await db.query(
  "insert into public.product_variants(product_id,label,price_mwk,stock) values($1,'Small',900,3) returning id",
  [variantProduct.rows[0].id]
 )).rows[0].id;
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,variantProduct.rows[0].id,'active']);
 await role('anon');
 const variantCatalog=await db.query(
  "select price_mwk,base_price_mwk,total_count from public.shop_catalog_page($1,'Variant inventory fixture',null,null,false,false,500,1000,'newest',24,0)",
  [shop]
 );
 assert.equal(variantCatalog.rows.length,1,'variant price should drive range filtering');
 assert.equal(variantCatalog.rows[0].price_mwk,900);
 assert.equal(variantCatalog.rows[0].base_price_mwk,900);
 assert.equal(Number(variantCatalog.rows[0].total_count),1);
 await role('authenticated',buyer);
 await db.query(
  'insert into public.cart_items(user_id,product_id,variant_id,qty) values($1,$2,$3,2)',
  [buyer,variantProduct.rows[0].id,variantId]
 );
 await role('authenticated',seller);
 await rejected(
  db.query('select public.set_shop_product_stock($1,$2,$3,$4)',[shop,variantProduct.rows[0].id,variantId,1]),
  '23514'
 );
 await db.query(
  'select public.set_shop_product_stock($1,$2,$3,$4)',[shop,variantProduct.rows[0].id,variantId,4]
 );
 await rejected(
  db.query('select public.set_shop_product_status($1,$2,$3)',[shop,variantProduct.rows[0].id,'archived']),
  '23514'
 );
 await role('authenticated',buyer);
 await db.query('delete from public.cart_items where user_id=$1 and product_id=$2',[buyer,variantProduct.rows[0].id]);
 await role('authenticated',seller);
 const ownedVariant=await db.query(
  'select stock,reserved_stock from public.shop_owner_variant_management where id=$1',[variantId]
 );
 assert.deepEqual(ownedVariant.rows[0],{stock:4,reserved_stock:0});
 await rejected(db.query('select reserved_stock from public.product_variants where id=$1',[variantId]),'42501');
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,variantProduct.rows[0].id,'archived']);

 const historicalProduct='30000000-0000-4000-8000-000000000001';
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,historicalProduct,'archived']);
 await db.exec('reset role');
 assert.equal((await db.query('select status from public.products where id=$1',[historicalProduct])).rows[0].status,'archived');
 assert.equal((await db.query('select count(*)::integer n from public.order_items where product_id=$1',[historicalProduct])).rows[0].n,1);
 await role('authenticated',seller);
 await db.query('select public.set_shop_product_status($1,$2,$3)',[shop,historicalProduct,'active']);

 const draft=await db.query(
  "insert into public.products(shop_id,title,price_mwk,stock,status) values($1,'Cleanup fixture',800,1,'draft') returning id",
  [shop]
 );
 await db.query('select public.delete_shop_draft_product($1,$2)',[shop,draft.rows[0].id]);
 assert.equal((await db.query('select id from public.products where id=$1',[draft.rows[0].id])).rows.length,0);
};
