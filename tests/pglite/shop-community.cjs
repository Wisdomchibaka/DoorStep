const assert=require('assert');

module.exports=async function test(db){
 const shop='20000000-0000-4000-8000-000000000001';
 const buyer='10000000-0000-4000-8000-000000000003';
 const seller='10000000-0000-4000-8000-000000000001';
 const role=async(name,user)=>{
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.exec('set role '+name);
 };

 await role('authenticated',buyer);
 await assert.rejects(
  db.query('select public.submit_shop_review($1,5::smallint,$2)',[shop,'Great shop']),
  error=>error.message.includes('received order')
 );

 await db.exec('reset role');
 await db.query(
  "insert into public.orders(id,buyer_id,shop_id,subtotal_mwk,status,payment_method,address,checkout_key) " +
  "values($1,$2,$3,500,'received','pay_on_delivery','{\"address\":\"Rumphi\"}',$4)",
  ['50000000-0000-4000-8000-000000000002',buyer,shop,'51000000-0000-4000-8000-000000000003']
 );
 await role('authenticated',buyer);
 const first=await db.query('select public.submit_shop_review($1,5::smallint,$2) as id',[shop,'Great local service']);
 const second=await db.query('select public.submit_shop_review($1,4::smallint,$2) as id',[shop,'Updated review']);
 assert.equal(first.rows[0].id,second.rows[0].id,'a buyer should update rather than duplicate their shop review');
 await assert.rejects(
  db.query('select public.submit_shop_review($1,5::smallint,$2)',[shop,'Contact me at wa.me/265991234567']),
  error=>error.code==='23514'
 );
 await assert.rejects(
  db.query(
   "insert into public.shop_reviews(shop_id,buyer_id,rating,comment) values($1,$2,5,'Direct write')",
   [shop,buyer]
  ),
  error=>error.code==='42501'
 );

 await role('anon');
 const publicReview=await db.query(
  'select rating,comment from public.shop_reviews_public where shop_id=$1',[shop]
 );
 assert.deepEqual(publicReview.rows,[{rating:4,comment:'Updated review'}]);
 const summary=await db.query(
  'select average_rating,review_count from public.shop_review_summary where shop_id=$1',[shop]
 );
 assert.deepEqual(summary.rows,[{average_rating:'4.00',review_count:1}]);

 await role('authenticated',buyer);
 await db.query('insert into public.follows(user_id,shop_id) values($1,$2)',[buyer,shop]);
 assert.equal((await db.query('select shop_id from public.follows where shop_id=$1',[shop])).rows.length,1);
 await role('authenticated','10000000-0000-4000-8000-000000000002');
 assert.equal((await db.query('select shop_id from public.follows where shop_id=$1',[shop])).rows.length,0,
  'customers must not see other customers’ follows');

 await db.exec('reset role');
 await db.query(
  "insert into public.orders(id,buyer_id,shop_id,subtotal_mwk,status,payment_method,address,checkout_key) " +
  "values($1,$2,$3,500,'received','pay_on_delivery','{\"address\":\"Rumphi\"}',$4)",
  ['50000000-0000-4000-8000-000000000004',seller,shop,'51000000-0000-4000-8000-000000000004']
 );
 await role('authenticated',seller);
 await assert.rejects(
  db.query('select public.submit_shop_review($1,5::smallint,$2)',[shop,'My own shop']),
  error=>error.message.includes('own shop')
 );

 await db.exec('reset role');
 await db.query('delete from public.shop_reviews where shop_id=$1 and buyer_id=$2',[shop,buyer]);
 await db.query('delete from public.follows where shop_id=$1 and user_id=$2',[shop,buyer]);
 await db.query(
  "delete from public.orders where id in ($1,$2)",
  ['50000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000004']
 );
};
