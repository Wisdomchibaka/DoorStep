import Link from 'next/link'
import { Frame } from './Frame'
import { Heading, money } from './UI'
import { MarketFields } from './MarketFields'
import { marketAction } from '@/app/marketplace/actions'
import { currentUser } from '@/lib/data'
import { marketplaceTestPayments } from '@/lib/marketplace/config'
import { paychanguConfigured } from '@/lib/marketplace/paychangu'

type Item = { id: string; product_title: string; qty: number; unit_price_mwk: number }
export async function MarketSaleDetail({ id, status, total, fee, payment, items, seller, buyer, error }: {
  id: string; status: string; total: number; fee: number; payment: string; items: Item[]
  seller: boolean; buyer: boolean; error?: string
}) {
  const { db } = await currentUser()
  const [{ data: sale },{ data: events }] = await Promise.all([
    db.from('market_sales').select('*').eq('order_id',id).maybeSingle(),
    db.from('market_money_events').select('*').eq('order_id',id)
  ])
  const paid = (events || []).filter(row => row.kind === 'paid').reduce((sum,row) => sum+row.amount_mwk,0)
  const refunded = (events || []).filter(row => row.kind === 'refund').reduce((sum,row) => sum+row.amount_mwk,0)
  return <Frame><div className="crumb"><Link href="/orders">Orders</Link> › {id.slice(0,8)}</div>
    <Heading title={'Shop order '+id.slice(0,8)} sub={'Delivery '+status.replaceAll('_',' ')+' · Payment '+payment}/>
    {error && <p className="notice" role="alert">{error}</p>}
    <section className="card form"><h2>Order items</h2>
      {items.map(item => <p key={item.id}>{item.product_title} × {item.qty} · {money(item.unit_price_mwk)} each</p>)}
      <p>Delivery {money(fee)}</p><strong>Total {money(total)}</strong>
      {sale?.tracking_reference && <p>{sale.carrier} · Tracking {sale.tracking_reference}</p>}
    </section>
    {seller && !sale?.fulfilled_at && !sale?.cancelled_at && <section className="card form"><h2>Fulfil order</h2>
      <form action={marketAction} className="form"><MarketFields action="fulfilSale" fields={{order:id}}/>
        <label>Carrier<input name="carrier" required/></label><label>Tracking reference<input name="tracking" required/></label>
        <button className="primary">Record dispatch</button></form></section>}
    {(seller || buyer) && !sale?.fulfilled_at && !sale?.cancelled_at &&
      <form action={marketAction}><MarketFields action="cancelSale" fields={{order:id}}/><button className="secondary">Cancel order</button></form>}
    {((seller && status === 'with_courier') || (buyer && status === 'arrived')) &&
      <form action={marketAction}><MarketFields action="advanceSale" fields={{order:id,stage:status === 'with_courier' ? 'arrived' : 'received'}}/>
        <button className="primary">{status === 'with_courier' ? 'Mark arrived' : 'Confirm delivery'}</button></form>}
    {paychanguConfigured() && buyer && !paid && !sale?.cancelled_at && <section className="card form"><h2>Pay with PayChangu</h2>
      <p className="muted">Pay securely via PayChangu mobile money or card.</p>
      <form action={marketAction}><MarketFields action="paychanguSale" fields={{order:id}}/>
        <button className="primary">Pay {money(total)} with PayChangu</button>
      </form>
    </section>}
    {marketplaceTestPayments() && <section className="card form"><h2>Development payment simulation</h2>
      <p className="muted">These actions record test outcomes only. No money is transferred.</p>
      {!paid && !sale?.cancelled_at && <form action={marketAction} className="row wrap">
        <MarketFields action="salePayment" fields={{order:id}} requestKey/><input type="hidden" name="amount" value={total}/>
        <button className="primary" name="kind" value="paid">Simulate success</button>
        <button className="secondary" name="kind" value="failed">Simulate failure</button></form>}
      {paid>refunded && <form action={marketAction} className="form">
        <MarketFields action="salePayment" fields={{order:id,kind:'refund'}} requestKey/>
        <label>Refund amount<input name="amount" type="number" min="1" max={paid-refunded} required/></label>
        <button className="secondary">Simulate refund</button></form>}
    </section>}
    {seller && sale?.fulfilled_at && <section><h2>Inspected returns</h2>{items.map(item =>
      <details className="card form" key={item.id}><summary>{item.product_title}</summary>
        <form action={marketAction} className="form"><MarketFields action="returnSale" fields={{order:id,item:item.id}} requestKey/>
          <label>Returned units<input name="units" type="number" min="1" max={item.qty} required/></label>
          <label>Units fit for resale<input name="sellable" type="number" min="0" max={item.qty} defaultValue="0" required/></label>
          <label>Reason<input name="reason" required/></label><button className="secondary">Record inspected return</button>
        </form></details>)}</section>}
  </Frame>
}
