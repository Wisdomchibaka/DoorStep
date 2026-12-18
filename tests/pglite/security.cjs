const assert=require('assert');
module.exports=async function test(db){
 const ids={seller:'10000000-0000-4000-8000-000000000001',buyer:'10000000-0000-4000-8000-000000000003',
 driver:'10000000-0000-4000-8000-000000000004',checker:'10000000-0000-4000-8000-000000000005',
 order:'50000000-0000-4000-8000-000000000001',shipment:'52000000-0000-4000-8000-000000000001',
 job:'53000000-0000-4000-8000-000000000001',product:'30000000-0000-4000-8000-000000000001',
 shop:'20000000-0000-4000-8000-000000000001'};
 const run=async sql=>db.query(sql);
 const role=async (r,id='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role '+r)};
 const fail=async(sql,code)=>{try{await run(sql);throw Error('Expected rejection: '+sql)}catch(e){if(code)assert.equal(e.code,code,e.message);else assert(!e.message.startsWith('Expected rejection'),e.message)}};
 const count=async sql=>Number((await run(sql)).rows[0].n);
 await role('authenticated',ids.driver);
 assert.equal(await count('select count(*) n from public.orders'),0);
 await fail("update public.profiles set is_admin=true where id='"+ids.driver+"'",'42501');
 await fail("update public.orders set subtotal_mwk=1 where id='"+ids.order+"'",'42501');
 await role('anon');
 await fail('select phone_whatsapp from public.profiles','42501');
 await fail('select phone_whatsapp from public.public_profiles','42703');
 assert.equal(await count('select count(*) n from public.active_listings'),5);
 await role('authenticated',ids.buyer);
 assert.equal(await count('select count(*) n from public.orders'),1);
 await fail("select public.submit_review('"+ids.job+"',5::smallint,'{}',null)");
 await run("select public.complete_job('"+ids.job+"')");
 await run("select public.submit_review('"+ids.job+"',5::smallint,'{}','Good trip')");
 assert.equal(await count("select review_count n from public.driver_rating_summary where driver_id='"+ids.driver+"' and rating_group='car_truck'"),1);
 await fail("select public.submit_review('"+ids.job+"',5::smallint,'{}',null)",'23505');
 await run("insert into public.cart_items(user_id,product_id,qty) values('"+ids.buyer+"','"+ids.product+"',2)");
 const checkout="select public.place_order('"+ids.shop+"','{\"address\":\"Rumphi Boma\"}','pay_on_delivery','54000000-0000-4000-8000-000000000001') id";
 const first=(await run(checkout)).rows[0].id;
 assert.equal((await run(checkout)).rows[0].id,first);
 assert.equal(await count("select subtotal_mwk n from public.orders where id='"+first+"'"),25000);
 await fail("select public.submit_product_review((select id from public.order_items where order_id='"+first+"' limit 1),5::smallint,null)");
 const promoProduct='30000000-0000-4000-8000-000000000007';
 assert.equal(await count("select price_mwk n from public.product_catalog_prices where product_id='"+promoProduct+"' and variant_id is null"),7200);
 await run("insert into public.cart_items(user_id,product_id,qty) values('"+ids.buyer+"','"+promoProduct+"',1)");
 const discounted=(await run("select public.place_order('20000000-0000-4000-8000-000000000002','{\"address\":\"Mzuzu\"}','pay_on_delivery','54000000-0000-4000-8000-000000000002') id")).rows[0].id;
 assert.equal(await count("select subtotal_mwk n from public.orders where id='"+discounted+"'"),7200);
 await fail("select public.review_shipment('"+ids.shipment+"',true,4500,null)");
 await db.exec('reset role');
 await run('update public.app_settings set is_free_launch_mode=false');
 await role('authenticated',ids.buyer);
 assert.equal((await run("select public.contact_for('"+ids.driver+"') c")).rows[0].c,null);
 await role('authenticated',ids.checker);
 await run("select public.review_shipment('"+ids.shipment+"',true,4600,'Corrected')");
 assert.equal(await count("select total_mwk n from public.orders where id='"+ids.order+"'"),17100);
 await db.exec('reset role');
 const payment='55000000-0000-4000-8000-000000000001';
 await run("insert into public.payments(id,user_id,purpose,amount_mwk) values('"+payment+"','"+ids.buyer+"','weekly_pass',500)");
 await role('authenticated',ids.buyer);
 await fail("select public.fulfill_payment('"+payment+"','test-ref',500)",'42501');
 await role('service_role');
 await run("select public.fulfill_payment('"+payment+"','test-ref',500)");
 const expiry=(await run("select pass_expires_at from public.profiles where id='"+ids.buyer+"'")).rows[0].pass_expires_at;
 await run("select public.fulfill_payment('"+payment+"','test-ref',500)");
 assert.equal(+(await run("select pass_expires_at from public.profiles where id='"+ids.buyer+"'")).rows[0].pass_expires_at,+expiry);
 await db.exec('reset role');
 console.log('PASS RLS, private contacts, checkout idempotency, review eligibility and receipt approval');
};
