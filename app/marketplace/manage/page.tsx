import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Empty, Heading, money } from '@/components/UI'
import { PhotoInput } from '@/components/PhotoInput'
import { MarketFields } from '@/components/MarketFields'
import { marketAction } from '@/app/marketplace/actions'
import { marketContext, checked } from '@/lib/marketplace/page-data'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'
export default async function ManageWholesale({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  notFound()
  const { db, shops } = await marketContext()
  const { error } = await searchParams
  const wholesalers = shops.filter(shop => shop.shop_type === 'wholesale')
  const [skuResult,offerResult,tierResult,balanceResult] = await Promise.all([
    db.from('market_skus').select('*').order('title'),
    db.from('market_offers').select('*').in('shop_id',wholesalers.map(shop => shop.id)),
    db.from('market_offer_tiers').select('*'),
    db.from('market_balances').select('*').in('shop_id',wholesalers.map(shop => shop.id))
  ])
  const skus = checked(skuResult,'Could not load catalogue.')
  const offers = checked(offerResult,'Could not load offers.')
  const tiers = checked(tierResult,'Could not load price breaks.')
  const balances = checked(balanceResult,'Could not load stock.')
  return <Frame><div className="crumb"><Link href="/marketplace">Wholesale marketplace</Link> › Manage</div>
    <Heading title="My wholesale store" sub="Manage packaging, prices and supplier stock."/>
    {error && <p className="notice" role="alert">{error}</p>}
    {!wholesalers.length ? <Empty>Open a wholesale shop first. <Link href="/create?type=shop">Open shop ›</Link></Empty> :
      <section><h2>New wholesale offer</h2><form action={marketAction} className="card form">
        <MarketFields action="createOffer" requestKey/>
        <label>Wholesale shop<select name="shop" required>{wholesalers.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}</select></label>
        <label>Shared product<select name="sku" defaultValue=""><option value="">Create a new product identity</option>
          {skus.map(sku => <option key={sku.id} value={sku.id}>{sku.title} · {sku.base_unit}</option>)}</select></label>
        <label>Product name<input name="title" maxLength={180} required/></label>
        <label>Description<textarea name="description" rows={3}/></label>
        <label>Base unit<input name="base_unit" placeholder="bottle" maxLength={40} required/></label>
        <label>Purchase unit<input name="pack_unit" placeholder="carton" maxLength={40} required/></label>
        <label>Base units per purchase unit<input name="units" type="number" min="1" defaultValue="1" required/></label>
        <label>Price per purchase unit (MWK)<input name="price" type="number" min="1" required/></label>
        <label>Minimum purchase units<input name="minimum" type="number" min="1" defaultValue="1" required/></label>
        <label>Opening stock in purchase units<input name="opening" type="number" min="0" defaultValue="0" required/></label>
        <label>Delivery fee per order (MWK)<input name="delivery" type="number" min="0" defaultValue="0" required/></label>
        <label>Bulk prices, one quantity,price per line<textarea name="tiers" placeholder="4,90000" rows={3}/></label>
        {[0,1,2,3].map(index => <PhotoInput key={index} name={'photo_'+index} label={index === 0 ? 'Cover photo' : 'Additional photo '+index}/>)}
        <button className="primary">Publish wholesale offer</button>
      </form></section>}
    <section><h2>My offers</h2>{!offers.length ? <Empty>No offers yet.</Empty> : offers.map(offer => {
      const sku = skus.find(row => row.id === offer.sku_id)
      const balance = balances.find(row => row.shop_id === offer.shop_id && row.sku_id === offer.sku_id)
      const breaks = tiers.filter(row => row.offer_id === offer.id).map(row => row.min_packs+','+row.price_mwk).join('\n')
      return <article className="card form" key={offer.id}><h3>{sku?.title || 'Product'}</h3>
        <p>{money(offer.price_mwk)} / {offer.pack_unit} · {offer.units_per_pack} {sku?.base_unit || 'units'} per pack</p>
        <p>On hand {balance?.on_hand || 0} · Reserved {balance?.reserved || 0}</p>
        <details><summary>Edit offer</summary><form action={marketAction} className="form">
          <MarketFields action="updateOffer" fields={{offer:offer.id}}/>
          <label>Price per pack<input name="price" type="number" min="1" defaultValue={offer.price_mwk} required/></label>
          <label>Minimum packs<input name="minimum" type="number" min="1" defaultValue={offer.min_packs} required/></label>
          <label>Delivery fee (MWK)<input name="delivery" type="number" min="0" defaultValue={offer.delivery_fee_mwk} required/></label>
          <label>Bulk prices, quantity,price<textarea name="tiers" defaultValue={breaks}/></label>
          <label className="check-row"><input type="checkbox" name="active" defaultChecked={offer.active}/> Offer active</label>
          <button className="primary">Save terms</button>
        </form></details>
        <details><summary>Adjust supplier stock</summary><form action={marketAction} className="form">
          <MarketFields action="adjustStock" fields={{offer:offer.id}} requestKey/>
          <label>Base units<select name="direction"><option value="add">Add</option><option value="remove">Remove</option></select></label>
          <label>Quantity<input name="amount" type="number" min="1" required/></label>
          <label>Reason<input name="reason" required/></label><button className="secondary">Record adjustment</button>
        </form></details>
      </article>
    })}</section>
    <p><Link className="secondary" href="/marketplace/purchases">View wholesale orders</Link></p>
  </Frame>
}
