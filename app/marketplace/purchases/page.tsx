import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Empty, Heading, money } from '@/components/UI'
import { marketContext, checked } from '@/lib/marketplace/page-data'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export default async function WholesaleOrders() {
  notFound()
  const { db, shops } = await marketContext()
  const ids = shops.map(shop => shop.id)
  const [bought,sold] = ids.length ? await Promise.all([
    db.from('market_purchases').select('*').in('buyer_shop_id',ids).order('created_at',{ascending:false}),
    db.from('market_purchases').select('*').in('supplier_shop_id',ids).order('created_at',{ascending:false})
  ]) : [{data:[],error:null},{data:[],error:null}]
  const purchases = checked(bought,'Could not load purchases.')
  const sales = checked(sold,'Could not load supplier orders.')
  return <Frame><div className="crumb"><Link href="/marketplace">Wholesale marketplace</Link> › Orders</div>
    <Heading title="Wholesale orders" sub="Track purchases and supplier fulfilment."/>
    {([['My purchases',purchases],['Supplier orders',sales]] as const).map(([title,rows]) => <section key={title}>
      <h2>{title}</h2>{!rows.length ? <Empty>No orders yet.</Empty> : rows.map(row =>
        <Link className="sheet-link" key={row.id} href={'/marketplace/purchases/'+row.id}>
          <span>{row.packs} packs · {money(row.subtotal_mwk+row.delivery_fee_mwk)}</span>
          <span>{row.state.replaceAll('_',' ')} · {row.payment_state} ›</span>
        </Link>)}</section>)}
  </Frame>
}
