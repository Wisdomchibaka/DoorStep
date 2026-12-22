const assert=require('assert');

module.exports=async function test(db){
 const shop='20000000-0000-4000-8000-000000000001';
 const product='30000000-0000-4000-8000-000000000001';
 const update=await db.query(
  "update public.shops set opening_hours=$1,warranty_note=$2,pickup_note=$3 where id=$4",
  ['Mon-Sat, 08:00-17:30','12-month warranty','Store pickup available',shop]
 );
 assert.equal(update.rowCount,1,'seed shop was not present');
 await db.query("update public.products set brand=$1 where id=$2",['Fixture Tech',product]);
 const publicShop=(await db.query(
  'select opening_hours,warranty_note,pickup_note from public.shop_storefront where id=$1',[shop]
 )).rows[0];
 assert.deepEqual(publicShop,{opening_hours:'Mon-Sat, 08:00-17:30',warranty_note:'12-month warranty',pickup_note:'Store pickup available'});
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-000000000001']);
 await db.exec('set role authenticated');
 const ownerShop=(await db.query(
  'select opening_hours,warranty_note,pickup_note from public.shop_owner_details where id=$1',[shop]
 )).rows[0];
 assert.deepEqual(ownerShop,publicShop);

 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-000000000003']);
 await db.exec('set role authenticated');
 await db.query(
  'insert into public.cart_items(user_id,product_id,qty) values($1,$2,$3)',
  ['10000000-0000-4000-8000-000000000003',product,3]
 );
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-000000000001']);
 await db.exec('set role authenticated');
 const reserved=(await db.query(
  'select reserved_stock from public.shop_owner_product_management where id=$1',[product]
 )).rows[0].reserved_stock;
 assert.equal(reserved,3);
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-000000000003']);
 await db.exec('set role authenticated');
 await db.query(
  'delete from public.cart_items where user_id=$1 and product_id=$2',
  ['10000000-0000-4000-8000-000000000003',product]
 );
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-000000000001']);
 await db.exec('set role authenticated');
 assert.equal((await db.query('select reserved_stock from public.shop_owner_product_management where id=$1',[product])).rows[0].reserved_stock,0);
};
