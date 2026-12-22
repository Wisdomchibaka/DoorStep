const assert=require('assert');

module.exports=async function test(db){
 await db.exec('reset role');
 const product='30000000-0000-4000-8000-000000000001';
 const shop='20000000-0000-4000-8000-000000000001';
 const detects=async(text)=>{
  const result=await db.query(
   'select doorstep_private.contains_contact_details($1) detected',[text]
  );
  return result.rows[0].detected;
 };

 for(const text of [
  '+265 991 234 567',
  'Call 0991234567',
  'seller@example.com',
  'https://instagram.com/example-shop',
  'wa.me/265991234567'
 ]){
  assert.equal(await detects(text),true,'contact detail was not detected: '+text);
 }
 for(const text of ['2 bags at 25000','500 ml bottle','Open daily from 08:00 to 17:30']){
  assert.equal(await detects(text),false,'ordinary product text was rejected: '+text);
 }

 const sanitized=await db.query(
  "select doorstep_private.public_text('Contact seller@example.com for details') text"
 );
 assert.equal(sanitized.rows[0].text,'');

 await db.query(
  "update public.products set description='2 bags at 25000' where id=$1",[product]
 );
 await assert.rejects(
  db.query("update public.products set description='Call 0991234567' where id=$1",[product]),
  error=>error.code==='23514'
 );
 await assert.rejects(
  db.query("update public.shops set tagline='https://instagram.com/example-shop' where id=$1",[shop]),
  error=>error.code==='23514'
 );
 await assert.rejects(
  db.query("update public.shops set slug='wa.me/265991234567' where id=$1",[shop]),
  error=>error.code==='23514'
 );
};
