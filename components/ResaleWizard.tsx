import Link from 'next/link'
import { perform } from '@/app/actions'
import { money, Photo } from '@/components/UI'
import { displayShopName } from '@/lib/brand'

type Source = { id: string; title: string; unit: string; min_order_qty: number; price_mwk: number; min_resale_price_mwk: number | null }
type Variant = { id: string; label: string; price_mwk: number; stock: number }
type Shop = { id: string; name: string }

export function ResaleWizard({ source, variants, shops, photo, error }: {
  source: Source; variants: Variant[]; shops: Shop[]; photo?: string | null; error?: string
}) {
  return <form action={perform} className="card form product-wizard">
    <input type="hidden" name="action" value="resale"/>
    <input type="hidden" name="source_product" value={source.id}/>
    <input type="hidden" name="returnTo" value={'/resell?source='+source.id}/>
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="row"><div className="bag-thumb"><Photo src={photo} label={source.title}/></div><div><h2>{source.title}</h2>
      <p>{money(source.price_mwk)} / {source.unit} · Supplier minimum {source.min_order_qty}</p></div></div>
    {!shops.length && <p className="notice">Create a published retail shop to list this product. <Link href="/create?type=shop">Open a shop ›</Link></p>}
    <label>Retail shop<select name="shop" required defaultValue=""><option value="" disabled>Select your shop</option>
      {shops.map(shop => <option key={shop.id} value={shop.id}>{displayShopName(shop.name)}</option>)}</select></label>
    <label>Fulfillment<select name="fulfillment" defaultValue="hold_stock"><option value="hold_stock">I hold stock</option>
      <option value="order_on_request">Order from supplier when a customer buys</option></select></label>
    <label>Retail price per {source.unit} (MWK)<input name="price" type="number" min={source.min_resale_price_mwk || 1} max="1000000000" required/></label>
    <label>Available quantity<input name="stock" type="number" min="0" max="1000000000" defaultValue="0" required/></label>
    {variants.map(variant => <fieldset className="product-variant-row" key={variant.id}><legend>{variant.label} · {money(variant.price_mwk)} wholesale</legend>
      <input type="hidden" name="source_variant_id" value={variant.id}/>
      <label>Retail price (MWK)<input name="variant_price" type="number" min={source.min_resale_price_mwk || 1} max="1000000000" required/></label>
      <label>Available quantity<input name="variant_stock" type="number" min="0" max="1000000000" defaultValue="0" required/></label>
    </fieldset>)}
    {[1,2,3].map(tier => <fieldset className="product-variant-row" key={tier}><legend>Optional bulk price {tier}</legend>
      <label>Minimum quantity<input name="tier_min_qty" type="number" min="2" max="1000000000"/></label>
      <label>Retail price per unit (MWK)<input name="tier_price" type="number" min={source.min_resale_price_mwk || 1} max="1000000000"/></label>
    </fieldset>)}
    <label className="check-row"><input name="show_supplier" type="checkbox"/> Show the supplier name to customers</label>
    <p className="muted">The product name, description, category and photos are copied into your listing.</p>
    <div className="row wrap"><button className="primary" name="publish" value="true" disabled={!shops.length}>Publish listing</button>
      <button className="secondary" name="publish" value="false" disabled={!shops.length}>Save draft</button></div>
  </form>
}
