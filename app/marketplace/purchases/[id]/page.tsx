import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Heading, money } from '@/components/UI'
import { MarketFields } from '@/components/MarketFields'
import { marketAction } from '@/app/marketplace/actions'
import { marketContext, checked } from '@/lib/marketplace/page-data'
import { marketplaceTestPayments } from '@/lib/marketplace/config'
import { paychanguConfigured } from '@/lib/marketplace/paychangu'

export const dynamic = 'force-dynamic'
export default async function PurchaseDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()
  const { db, shops } = await marketContext()
  const { error } = await searchParams
  const { data: purchase } = await db.from('market_purchases').select('*').eq('id',id).maybeSingle()
  if (!purchase) notFound()
  const buying = shops.some(shop => shop.id === purchase.buyer_shop_id)
  const selling = shops.some(shop => shop.id === purchase.supplier_shop_id)
  const [skuResult,offerResult,shipResult,eventResult] = await Promise.all([
    db.from('market_skus').select('*').eq('id',purchase.sku_id).maybeSingle(),
    db.from('market_offers').select('*').eq('id',purchase.offer_id).maybeSingle(),
    db.from('market_shipments').select('*').eq('purchase_id',id),
    db.from('market_money_events').select('*').eq('purchase_id',id).order('created_at')
  ])
  const sku = skuResult.data
  const offer = offerResult.data
  const shipments = checked(shipResult,'Could not load shipments.')
  const events = checked(eventResult,'Could not load payment events.')
  const receiptsResult = shipments.length
    ? await db.from('market_receipts').select('*').in('shipment_id',shipments.map(row => row.id))
    : { data:[], error:null }
  const receipts = checked(receiptsResult,'Could not load receipts.')
  const remainingPacks = (purchase.base_units-purchase.dispatched_units-purchase.cancelled_units)/purchase.units_per_pack
  const total = purchase.subtotal_mwk+purchase.delivery_fee_mwk
  const refunded = events.filter(row => row.kind === 'refund').reduce((sum,row) => sum+row.amount_mwk,0)
  return <Frame><div className="crumb"><Link href="/marketplace/purchases">Wholesale orders</Link> › {id.slice(0,8)}</div>
    <Heading title={'Wholesale order '+id.slice(0,8)} sub={sku?.title || 'Product'}/>
    {error && <p className="notice" role="alert">{error}</p>}
    <section className="card form"><h2>Order summary</h2>
      <p>{purchase.packs} {offer?.pack_unit || 'packs'} · {purchase.base_units} {sku?.base_unit || 'units'}</p>
      <p>Goods {money(purchase.subtotal_mwk)} · Delivery {money(purchase.delivery_fee_mwk)}</p>
      <strong>Total {money(total)}</strong><p>Fulfilment {purchase.state.replaceAll('_',' ')} · Payment {purchase.payment_state}</p>
      <p>Dispatched {purchase.dispatched_units} · Resolved {purchase.resolved_units} · Cancelled {purchase.cancelled_units}</p>
    </section>
    {paychanguConfigured() && buying && purchase.payment_state === 'pending' && purchase.state !== 'cancelled' && <section className="card form"><h2>Pay with PayChangu</h2>
      <p className="muted">Complete your wholesale payment via PayChangu mobile money or card.</p>
      <form action={marketAction}><MarketFields action="paychanguPurchase" fields={{purchase:id}}/>
        <button className="primary">Pay {money(total)} with PayChangu</button>
      </form>
    </section>}
    {marketplaceTestPayments() && buying && <section className="card form"><h2>Development payment simulation</h2>
      <p className="muted">These actions record test outcomes only. No money is transferred.</p>
      {purchase.payment_state === 'pending' && purchase.state !== 'cancelled' &&
        <form action={marketAction} className="row wrap"><MarketFields action="payment" fields={{purchase:id}} requestKey/>
          <input type="hidden" name="amount" value={total}/>
          <button className="primary" name="kind" value="paid">Simulate success</button>
          <button className="secondary" name="kind" value="failed">Simulate failure</button>
        </form>}
      {['paid','part_refunded'].includes(purchase.payment_state) && <form action={marketAction} className="form">
        <MarketFields action="payment" fields={{purchase:id,kind:'refund'}} requestKey/>
        <label>Refund amount (MWK)<input name="amount" type="number" min="1" max={total-refunded} required/></label>
        <button className="secondary">Simulate refund</button>
      </form>}
    </section>}
    {selling && purchase.payment_state === 'paid' && remainingPacks>0 && <section className="card form"><h2>Dispatch</h2>
      <form action={marketAction} className="form"><MarketFields action="dispatch" fields={{purchase:id}} requestKey/>
        <label>Packs to dispatch<input name="packs" type="number" min="1" max={remainingPacks} defaultValue={remainingPacks} required/></label>
        <label>Carrier<input name="carrier" required/></label><label>Tracking reference<input name="tracking" required/></label>
        <button className="primary">Record dispatch</button></form></section>}
    {['ordered','part_dispatched','part_received'].includes(purchase.state) && remainingPacks>0 && (buying || selling) &&
      <form action={marketAction}><MarketFields action="cancelPurchase" fields={{purchase:id}}/>
        <button className="secondary">Cancel undispatched remainder</button></form>}
    <section><h2>Shipments and receipts</h2>{!shipments.length ? <p className="muted">Awaiting dispatch.</p> : shipments.map(shipment => {
      const rows = receipts.filter(row => row.shipment_id === shipment.id)
      const remaining = shipment.units-shipment.resolved_units
      return <article className="card form" key={shipment.id}>
        <strong>{shipment.carrier || 'Shipment'} · {shipment.tracking_reference || 'No tracking reference'}</strong>
        <p>{shipment.units} dispatched · {remaining} awaiting receipt</p>
        {rows.map(row => <p key={row.id}>Accepted {row.accepted_units} · Damaged {row.damaged_units}</p>)}
        {buying && remaining>0 && <form action={marketAction} className="form">
          <MarketFields action="receive" fields={{purchase:id,shipment:shipment.id}} requestKey/>
          <label>Accepted base units<input name="accepted" type="number" min="0" max={remaining} required/></label>
          <label>Damaged base units<input name="damaged" type="number" min="0" max={remaining} defaultValue="0" required/></label>
          <button className="primary">Confirm receipt</button></form>}
      </article>
    })}</section>
    {buying && <p><Link className="secondary" href={'/marketplace/stock?shop='+purchase.buyer_shop_id}>Add received stock to my shop</Link></p>}
  </Frame>
}
