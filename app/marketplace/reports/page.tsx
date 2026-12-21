import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Empty, Heading, money } from '@/components/UI'
import { marketContext, checked } from '@/lib/marketplace/page-data'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export default async function FinancialReports({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  notFound()
  const { db, shops } = await marketContext()
  const { shop:requested } = await searchParams
  const shop = shops.find(row => row.id === requested) || shops[0]
  if (!shop) return <Frame><Heading title="Financial reports"/><Empty>Open a shop first.</Empty></Frame>
  const [journalResult,buyResult,sellResult] = await Promise.all([
    db.from('market_journal_entries').select('*').eq('shop_id',shop.id).order('created_at',{ascending:false}),
    db.from('market_purchases').select('*').eq('buyer_shop_id',shop.id),
    db.from('market_purchases').select('*').eq('supplier_shop_id',shop.id)
  ])
  const journal = checked(journalResult,'Could not load financial entries.')
  const purchases = checked(buyResult,'Could not load purchases.')
  const supplierOrders = checked(sellResult,'Could not load supplier orders.')
  const ids = [...new Set([...purchases,...supplierOrders].map(row => row.id))]
  const events = ids.length ? checked(await db.from('market_money_events').select('*').in('purchase_id',ids),'Could not load payments.') : []
  const sum = (kind: string) => journal.filter(row => row.kind === kind).reduce((total,row) => total+row.amount_mwk,0)
  const refunds = events.filter(row => row.kind === 'refund').reduce((total,row) => total+row.amount_mwk,0)
  const outstanding = purchases.filter(row => row.payment_state === 'pending' && row.state !== 'cancelled')
    .reduce((total,row) => total+row.subtotal_mwk+row.delivery_fee_mwk,0)
  const netCost = journal.reduce((total,row) => total+
    (row.debit_account === 'cost_of_goods' ? row.amount_mwk : 0)-
    (row.credit_account === 'cost_of_goods' ? row.amount_mwk : 0),0)
  return <Frame><div className="crumb"><Link href="/marketplace">Wholesale marketplace</Link> › Reports</div>
    <Heading title="Financial reports" sub="Marketplace entries for your shop."/>
    <form action="/marketplace/reports" className="row wrap"><label>Shop<select name="shop" defaultValue={shop.id}>
      {shops.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><button className="secondary">View report</button></form>
    <section className="card form"><h2>Summary</h2>
      <p>Wholesale purchases placed · {money(purchases.filter(row => row.state !== 'cancelled').reduce((n,row) => n+row.subtotal_mwk,0))}</p>
      <p>Wholesale sales received by buyers · {money(sum('wholesale_sale'))}</p>
      <p>Retail sales · {money(sum('retail_sale'))}</p><p>Cost of goods, after sellable returns · {money(netCost)}</p>
      <p><strong>Gross retail margin before refunds and fees · {money(sum('retail_sale')-netCost)}</strong></p>
      <p>Retail delivery fees · {money(sum('delivery_fee'))}</p>
      <p>Wholesale payment refunds · {money(refunds)}</p><p>Pending wholesale purchases · {money(outstanding)}</p>
      <p className="muted">Platform fees and payouts require an agreed settlement schedule. They are not included in this report.</p>
    </section>
    <section><h2>Journal entries</h2>{!journal.length ? <Empty>No entries yet.</Empty> : journal.map(row =>
      <article className="card" key={row.id}><strong>{row.kind.replaceAll('_',' ')} · {money(row.amount_mwk)}</strong>
        <p>{row.debit_account.replaceAll('_',' ')} / {row.credit_account.replaceAll('_',' ')}</p>
        <small>{new Date(row.created_at).toLocaleString()}</small></article>)}</section>
  </Frame>
}
