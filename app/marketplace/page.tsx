import Link from 'next/link'
import { randomUUID } from 'node:crypto'
import { Frame } from '@/components/Frame'
import { Empty, Heading, money, Photo } from '@/components/UI'
import { MarketPurchaseForm } from '@/components/MarketPurchaseForm'
import { marketContext, checked } from '@/lib/marketplace/page-data'

export const dynamic = 'force-dynamic'
export default async function Marketplace({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { db, shops } = await marketContext()
  const { error } = await searchParams
  const [offerResult,skuResult,tierResult,balanceResult,shopResult] = await Promise.all([
    db.from('market_offers').select('*').eq('active',true),
    db.from('market_skus').select('*'),
    db.from('market_offer_tiers').select('*'),
    db.from('market_balances').select('*'),
    db.from('shops').select('id,name')
  ])
  const offers = checked(offerResult,'Marketplace offers are unavailable.')
  const skus = checked(skuResult,'Marketplace catalogue is unavailable.')
  const tiers = checked(tierResult,'Price breaks are unavailable.')
  const balances = checked(balanceResult,'Stock is unavailable.')
  const sellers = checked(shopResult,'Suppliers are unavailable.')
  const retailShops = shops.filter(shop => shop.shop_type === 'retail')
  return <Frame>
    <Heading title="Wholesale marketplace" sub="Source stock for your own retail shop."/>
    <nav className="row wrap"><Link className="secondary" href="/marketplace/manage">Wholesale store</Link>
      <Link className="secondary" href="/marketplace/purchases">Wholesale orders</Link>
      <Link className="secondary" href="/marketplace/stock">My shop stock</Link>
      <Link className="secondary" href="/marketplace/reports">Financial reports</Link></nav>
    {error && <p className="notice" role="alert">{error}</p>}
    {!retailShops.length && <p className="notice">Open a retail shop before placing a wholesale order. <Link href="/create?type=shop">Open a shop ›</Link></p>}
    <section><h2>Supplier offers</h2>
      {!offers.length ? <Empty>No wholesale offers yet.</Empty> : offers.map(offer => {
        const sku = skus.find(row => row.id === offer.sku_id)
        const seller = sellers.find(row => row.id === offer.shop_id)
        const stock = balances.find(row => row.shop_id === offer.shop_id && row.sku_id === offer.sku_id)
        const available = Math.floor(((stock?.on_hand || 0)-(stock?.reserved || 0))/offer.units_per_pack)
        const breaks = tiers.filter(row => row.offer_id === offer.id).sort((a,b) => a.min_packs-b.min_packs)
        return <article className="card form" key={offer.id}>
          <div className="row"><div className="bag-thumb"><Photo src={sku?.photo_url} label={sku?.title || 'Product'}/></div>
            <div><h3>{sku?.title || 'Product'}</h3><p>{seller?.name || 'Supplier'}</p></div></div>
          <strong>{money(offer.price_mwk)} / {offer.pack_unit}</strong>
          <p>{offer.units_per_pack} {sku?.base_unit || 'units'} per {offer.pack_unit} · Minimum {offer.min_packs} · {available} available</p>
          {sku?.description && <p>{sku.description}</p>}
          {breaks.map(tier => <small key={tier.min_packs}>{tier.min_packs}+ {offer.pack_unit}s · {money(tier.price_mwk)} each</small>)}
          {available >= offer.min_packs
            ? <MarketPurchaseForm offer={offer.id} requestKey={randomUUID()} minimum={offer.min_packs} price={offer.price_mwk}
                delivery={offer.delivery_fee_mwk} pack={offer.pack_unit} units={offer.units_per_pack} available={available}
                tiers={breaks} shops={retailShops.filter(shop => shop.id !== offer.shop_id)}/>
            : <p className="muted">Insufficient stock for the minimum order.</p>}
        </article>
      })}
    </section>
  </Frame>
}
