import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Empty, Heading, money } from '@/components/UI'
import { MarketFields } from '@/components/MarketFields'
import { marketAction } from '@/app/marketplace/actions'
import { marketContext, checked } from '@/lib/marketplace/page-data'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export default async function ShopStock({ searchParams }: { searchParams: Promise<{ shop?: string; error?: string }> }) {
  notFound()
  const { db, shops } = await marketContext()
  const params = await searchParams
  const retail = shops.filter(shop => shop.shop_type === 'retail')
  const shop = retail.find(row => row.id === params.shop) || retail[0]
  const [skuResult,balanceResult,listingResult,lotResult,termsResult,movementResult] = await Promise.all([
    db.from('market_skus').select('*'),
    db.from('market_balances').select('*').eq('shop_id',shop?.id || '00000000-0000-0000-0000-000000000000'),
    db.from('market_listings').select('listing_id,product_id,shop_id,sku_id,retail_price_mwk,retail_description,active').eq('shop_id',shop?.id || '00000000-0000-0000-0000-000000000000'),
    db.from('market_lots').select('*').eq('shop_id',shop?.id || '00000000-0000-0000-0000-000000000000'),
    db.from('market_shop_terms').select('*').eq('shop_id',shop?.id || '00000000-0000-0000-0000-000000000000').maybeSingle(),
    db.from('market_movements').select('*').eq('shop_id',shop?.id || '00000000-0000-0000-0000-000000000000').order('created_at',{ascending:false}).limit(100)
  ])
  const skus = checked(skuResult,'Could not load catalogue.')
  const balances = checked(balanceResult,'Could not load stock.')
  const listings = checked(listingResult,'Could not load listings.')
  const lots = checked(lotResult,'Could not load receipt lots.')
  const productResult = listings.length ? await db.from('products').select('id,title,price_mwk').in('id',listings.map(row => row.product_id)) : { data:[], error:null }
  const products = checked(productResult,'Could not load retail prices.')
  return <Frame><div className="crumb"><Link href="/marketplace">Wholesale marketplace</Link> › My stock</div>
    <Heading title="My shop stock" sub="Publish received stock and set your own retail prices."/>
    {params.error && <p className="notice" role="alert">{params.error}</p>}
    {!shop ? <Empty>Open a retail shop first. <Link href="/create?type=shop">Open shop ›</Link></Empty> : <>
      <form className="row wrap" action="/marketplace/stock"><label>Retail shop<select name="shop" defaultValue={shop.id}>
        {retail.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><button className="secondary">View stock</button></form>
      <form action={marketAction} className="card form"><MarketFields action="deliveryFee" fields={{shop:shop.id}}/>
        <label>Retail delivery fee per order (MWK)<input name="delivery" type="number" min="0"
          defaultValue={termsResult.data?.retail_delivery_fee_mwk || 0} required/></label>
        <button className="secondary">Save delivery fee</button></form>
      <section><h2>Received inventory</h2>{!balances.length ? <Empty>Receive a wholesale delivery to add stock here.</Empty> :
        balances.map(balance => {
          const sku = skus.find(row => row.id === balance.sku_id)
          const listing = listings.find(row => row.sku_id === balance.sku_id)
          const product = products.find(row => row.id === listing?.product_id)
          const cost = lots.filter(row => row.sku_id === balance.sku_id).reduce((sum,row) => sum+row.remaining_cost_mwk,0)
          return <article className="card form" key={balance.sku_id}><h3>{sku?.title || 'Product'}</h3>
            <p>On hand {balance.on_hand} · Reserved {balance.reserved} · Available {balance.on_hand-balance.reserved} {sku?.base_unit}</p>
            <small>Remaining receipt cost {money(cost)}</small>
            {product && listing ? <form action={marketAction} className="form"><MarketFields action="retailPrice" fields={{product:listing.listing_id}}/>
              <label>Retail price per {sku?.base_unit || 'unit'} (MWK)<input name="price" type="number" min="1" defaultValue={listing.retail_price_mwk} required/></label>
              <div className="row wrap"><button className="primary">Save retail price</button><Link className="secondary" href={'/products/'+product.id+'?listing='+listing.listing_id}>View listing</Link></div>
            </form> : balance.on_hand>0 && <form action={marketAction} className="form">
              <MarketFields action="addListing" fields={{shop:shop.id,sku:balance.sku_id}}/>
              <label>Retail price per {sku?.base_unit || 'unit'} (MWK)<input name="price" type="number" min="1" required/></label>
              <button className="primary">Add to my shop</button>
            </form>}
          </article>
        })}</section>
    </>}
    {shop && <section><h2>Recent stock movements</h2>{(movementResult.data || []).map(movement =>
      <div className="card" key={movement.id}><strong>{movement.kind.replaceAll('_',' ')}</strong>
        <p>On hand {movement.on_hand_delta > 0 ? '+' : ''}{movement.on_hand_delta} · Reserved {movement.reserved_delta > 0 ? '+' : ''}{movement.reserved_delta}</p>
        <small>{new Date(movement.created_at).toLocaleString()}</small></div>)}</section>}
    <p><Link className="secondary" href="/marketplace">Source stock</Link></p>
  </Frame>
}
