const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')

async function main() {
  const db = new PGlite()
  const query = async (sql, args = []) => (await db.query(sql, args)).rows
  const id = async (sql, args = []) => Object.values((await query(sql, args))[0])[0]
  const call = (name, args) => id('select public.'+name+'('+args.map((_, i) => '$'+(i+1)).join(',')+')', args)
  const uuid = randomUUID
  try {
    // Minimal business-schema and Supabase auth/RLS fixture matching the migration.
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin bypassrls;
      create schema if not exists auth;
      create schema if not exists doorstep_private;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create type public.order_stage as enum ('ordered','packed','with_courier','arrived','received','cancelled');
      create table public.shops(id uuid primary key default gen_random_uuid(), owner_id uuid);
      create table public.products(id uuid primary key default gen_random_uuid(),
        shop_id uuid not null references public.shops, title text not null, description text not null default '',
        price_mwk bigint not null, stock integer not null default 0, status text not null default 'draft', unit text not null default 'item',
        updated_at timestamptz not null default now());
      create table public.product_photos(product_id uuid references public.products, url text, sort_order integer);
      create table public.promotions(shop_id uuid, product_id uuid, discount_pct integer, is_active boolean,
        starts_at timestamptz, ends_at timestamptz);
      create table public.cart_items(id uuid primary key default gen_random_uuid(), user_id uuid not null,
        product_id uuid references public.products, variant_id uuid, qty integer not null);
      create table public.orders(id uuid primary key default gen_random_uuid(), buyer_id uuid not null,
        shop_id uuid references public.shops, subtotal_mwk bigint not null, delivery_fee_mwk bigint not null default 0,
        total_mwk bigint generated always as (subtotal_mwk+delivery_fee_mwk) stored,
        payment_method text, payment_status text not null default 'pending', address jsonb, checkout_key uuid not null,
        status public.order_stage not null default 'ordered', updated_at timestamptz not null default now(), unique(buyer_id,checkout_key));
      create table public.order_items(id uuid primary key default gen_random_uuid(), order_id uuid references public.orders,
        product_id uuid references public.products, product_title text not null, qty integer not null, unit_price_mwk bigint not null);
      create function doorstep_private.is_admin() returns boolean language sql stable security definer as $$ select false $$;
      create function doorstep_private.owns_shop(s uuid) returns boolean language sql stable security definer as $$
        select exists(select 1 from public.shops where id=s and owner_id=auth.uid())
      $$;
      create function doorstep_private.shop_team(s uuid) returns boolean language sql stable security definer as $$
        select doorstep_private.owns_shop(s)
      $$;
      create function doorstep_private.order_access(o uuid) returns boolean language sql stable security definer as $$
        select exists(select 1 from public.orders x where x.id=o and (x.buyer_id=auth.uid() or doorstep_private.shop_team(x.shop_id)))
      $$;
      grant usage on schema auth, doorstep_private to anon, authenticated, service_role;
    `)
    const migration = path.resolve(__dirname, '../../supabase/migrations/20261219230439_connected_marketplace.sql')
    await db.exec(fs.readFileSync(migration, 'utf8'))
    await db.exec(`select set_config('request.jwt.claim.role', 'service_role', false)`)
    const supplierUser = uuid()
    const otherSupplierUser = uuid()
    const shopUser = uuid()
    const otherShopUser = uuid()
    const supplier = await id('insert into shops(owner_id) values($1) returning id', [supplierUser])
    const otherSupplier = await id('insert into shops(owner_id) values($1) returning id', [otherSupplierUser])
    const shop = await id('insert into shops(owner_id) values($1) returning id', [shopUser])
    const otherShop = await id('insert into shops(owner_id) values($1) returning id', [otherShopUser])
    const makeOffer = (owner, sku, title, units, price, stock, tiers = [], photos = []) =>
      call('market_create_offer', [owner,sku,title,'bottle','Cooking oil',photos[0] || null,'carton',units,1,price,stock,JSON.stringify(tiers),uuid(),0,photos])
    const offer = await makeOffer(supplier,null,'Cooking oil',20,100000,5,[{min_packs: 4,price_mwk: 90000}],
      ['https://example.test/cover.jpg','https://example.test/second.jpg'])
    const sku = await id('select sku_id from market_offers where id=$1',[offer])
    const second = await makeOffer(otherSupplier,sku,'Cooking oil',10,48000,5)
    assert.equal(Number(await call('market_quote_offer',[offer,4])),90000)
    assert.equal(Number(await call('market_quote_offer',[offer,2])),100000)
    const buyKey = uuid()
    const purchase = await call('market_place_purchase',[shop,offer,2,buyKey,100000])
    assert.equal(await call('market_place_purchase',[shop,offer,2,buyKey,100000]),purchase)
    const balance = async owner => (await query('select on_hand,reserved from market_balances where shop_id=$1 and sku_id=$2',[owner,sku]))[0]
    assert.deepEqual(await balance(supplier),{on_hand:100,reserved:40})
    assert.equal(await balance(shop),undefined)
    const paymentKey = uuid()
    await call('market_purchase_payment',[purchase,'paid',200000,'test-payment',paymentKey])
    await call('market_purchase_payment',[purchase,'paid',200000,'test-payment',paymentKey])
    const shipment = await call('market_dispatch',[purchase,2,uuid()])
    assert.deepEqual(await balance(supplier),{on_hand:60,reserved:0})
    assert.equal(await balance(shop),undefined)
    const receiptKey = uuid()
    const receipt = await call('market_receive',[shipment,20,0,receiptKey])
    assert.equal(await call('market_receive',[shipment,20,0,receiptKey]),receipt)
    await call('market_receive',[shipment,20,0,uuid()])
    assert.deepEqual(await balance(shop),{on_hand:40,reserved:0})
    const listing = await call('market_add_listing',[shop,sku,6000])
    assert.equal(Number(await id('select count(*) from product_photos where product_id=$1',[listing])),2)
    await call('market_set_retail_price',[listing,6100])
    assert.equal(Number(await id('select price_mwk from market_offers where id=$1',[offer])),100000)
    await call('market_set_retail_price',[listing,6000])
    const buyer = uuid()
    await query('insert into cart_items(user_id,product_id,qty) values($1,$2,2)',[buyer,listing])
    const saleKey = uuid()
    const sale = await call('market_place_sale',[shop,buyer,JSON.stringify({address:'Lilongwe'}),saleKey,12000])
    assert.equal(await call('market_place_sale',[shop,buyer,JSON.stringify({address:'Lilongwe'}),saleKey,12000]),sale)
    assert.deepEqual(await balance(shop),{on_hand:40,reserved:2})
    assert.equal(Number(await id('select total_mwk from orders where id=$1',[sale])),12000)
    await call('market_fulfil_sale',[sale])
    await call('market_fulfil_sale',[sale])
    assert.deepEqual(await balance(shop),{on_hand:38,reserved:0})
    assert.equal(Number(await id('select sum(cost_mwk) from market_lot_allocations a join order_items i on i.id=a.order_item_id where i.order_id=$1',[sale])),10000)
    assert.equal(Number(await id("select sum(amount_mwk) from market_journal_entries where reference_id=$1 and kind='retail_sale'",[sale])),12000)
    assert.equal(Number(await id("select sum(amount_mwk) from market_journal_entries where kind='cost_of_goods'")),10000)
    await call('market_sale_payment',[sale,'paid',12000,'cash',uuid()])
    await call('market_sale_payment',[sale,'refund',6000,'refund',uuid()])
    await assert.rejects(call('market_sale_payment',[sale,'refund',7000,'too much',uuid()]))
    const saleItem = await id('select id from order_items where order_id=$1',[sale])
    const returned = await call('market_return_sale',[saleItem,1,1,'Inspected',uuid()])
    assert.ok(returned)
    assert.deepEqual(await balance(shop),{on_hand:39,reserved:0})
    await assert.rejects(call('market_return_sale',[saleItem,2,2,'Too many',uuid()]))
    const secondPurchase = await call('market_place_purchase',[shop,second,2,uuid(),48000])
    await call('market_purchase_payment',[secondPurchase,'paid',96000,'test-second',uuid()])
    const secondShipment = await call('market_dispatch',[secondPurchase,2,uuid()])
    await call('market_receive',[secondShipment,15,5,uuid()])
    assert.deepEqual(await balance(shop),{on_hand:54,reserved:0})
    const failed = await call('market_place_purchase',[otherShop,offer,1,uuid(),100000])
    await call('market_purchase_payment',[failed,'failed',0,'declined',uuid()])
    assert.deepEqual(await balance(supplier),{on_hand:60,reserved:0})
    const partial = await call('market_place_purchase',[otherShop,offer,2,uuid(),100000])
    await call('market_purchase_payment',[partial,'paid',200000,'partial',uuid()])
    const partialShipment = await call('market_dispatch',[partial,1,uuid()])
    await call('market_cancel_purchase',[partial])
    await call('market_receive',[partialShipment,18,2,uuid()])
    await call('market_purchase_payment',[partial,'refund',100000,'partial-refund',uuid()])
    assert.deepEqual(await balance(otherShop),{on_hand:18,reserved:0})
    await assert.rejects(call('market_receive',[partialShipment,1,0,uuid()]))
    const remaining = await balance(supplier)
    await assert.rejects(call('market_place_purchase',[otherShop,offer,100,uuid(),90000]))
    await assert.rejects(call('market_place_purchase',[otherShop,offer,1,uuid(),1]))
    assert.deepEqual(await balance(supplier),remaining)
    const cancelBuyer = uuid()
    await query('insert into cart_items(user_id,product_id,qty) values($1,$2,3)',[cancelBuyer,listing])
    const cancelled = await call('market_place_sale',[shop,cancelBuyer,JSON.stringify({address:'Test'}),uuid(),18000])
    await call('market_cancel_sale',[cancelled])
    assert.deepEqual(await balance(shop),{on_hand:54,reserved:0})
    const otherListing = await call('market_add_listing',[otherShop,sku,6500])
    assert.notEqual(otherListing,listing)
    await call('market_set_delivery_fee',[shop,500])
    await query("insert into promotions(shop_id,product_id,discount_pct,is_active,starts_at,ends_at) values($1,$2,10,true,now()-interval '1 hour',now()+interval '1 hour')",[shop,listing])
    const promotedBuyer = uuid()
    await query('insert into cart_items(user_id,product_id,qty) values($1,$2,1)',[promotedBuyer,listing])
    await assert.rejects(call('market_place_sale',[shop,promotedBuyer,'{}',uuid(),6000]))
    const promotedSale = await call('market_place_sale',[shop,promotedBuyer,'{}',uuid(),5900])
    assert.equal(Number(await id('select total_mwk from orders where id=$1',[promotedSale])),5900)
    await call('market_cancel_sale',[promotedSale])
    await assert.rejects(query('update products set stock=stock+1 where id=$1',[listing]))
    await call('market_update_offer',[offer,110000,1,JSON.stringify([{min_packs:4,price_mwk:95000}]),true,2500])
    assert.equal(Number(await call('market_quote_offer',[offer,4])),95000)
    await assert.rejects(call('market_place_purchase',[otherShop,offer,1,uuid(),110000,0]))
    const feePurchase = await call('market_place_purchase',[otherShop,offer,1,uuid(),110000,2500])
    await call('market_cancel_purchase',[feePurchase])
    assert.equal(Number(await id('select count(*) from market_movements')),Number(await id('select count(distinct operation_key) from market_movements')))

    // Verify RLS and RPC authorization isolation across anon, suppliers, shop owners, and buyers.
    const asRole = async (role, sub, fn) => {
      await db.exec('begin')
      try {
        await db.query("select set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.sub', $2, true)", [role, sub || ''])
        await db.exec('set local role ' + role)
        return await fn()
      } finally {
        await db.exec('rollback')
      }
    }
    const rejectAs = (role, sub, fn) => assert.rejects(() => asRole(role, sub, fn))
    await rejectAs('anon', '', () => call('market_create_offer', [supplier, null, 'X', 'u', '', null, 'p', 1, 1, 100, 0, '[]', uuid(), 0, []]))
    await rejectAs('anon', '', () => query('select * from market_journal_entries'))
    await rejectAs('authenticated', otherSupplierUser, () => call('market_update_offer', [offer, 50000, 1, '[]', true, 0]))
    await rejectAs('authenticated', otherSupplierUser, () => call('market_adjust_supplier_stock', [offer, 10, 'hack', uuid()]))
    await rejectAs('authenticated', otherSupplierUser, () => call('market_dispatch', [partial, 1, uuid()]))
    await asRole('authenticated', otherSupplierUser, async () => {
      assert.equal((await query('select * from market_movements where shop_id=$1', [supplier])).length, 0)
      assert.equal((await query('select * from market_journal_entries where shop_id=$1', [supplier])).length, 0)
    })
    await rejectAs('authenticated', otherShopUser, () => call('market_set_delivery_fee', [shop, 9999]))
    await rejectAs('authenticated', otherShopUser, () => call('market_add_listing', [shop, sku, 5000]))
    await rejectAs('authenticated', otherShopUser, () => call('market_set_retail_price', [listing, 1]))
    await asRole('authenticated', otherShopUser, async () => {
      assert.equal((await query('select * from market_lots where shop_id=$1', [shop])).length, 0)
      assert.equal((await query('select * from market_journal_entries where shop_id=$1', [shop])).length, 0)
    })
    await rejectAs('authenticated', buyer, () => call('market_fulfil_sale', [sale]))
    await rejectAs('authenticated', buyer, () => call('market_return_sale', [saleItem, 1, 1, 'self', uuid()]))
    await rejectAs('authenticated', buyer, () => call('market_place_sale', [shop, cancelBuyer, '{}', uuid(), 1000]))
    console.log('Connected marketplace PostgreSQL business & security scenarios passed')
  } finally { await db.close() }
}
main().catch(error => { console.error(error); process.exitCode=1 })
