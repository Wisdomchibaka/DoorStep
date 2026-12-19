'use client'

import { useRef, useState } from 'react'
import { perform } from '@/app/actions'
import { PhotoInput } from '@/components/PhotoInput'
import { displayShopName } from '@/lib/brand'

type ShopOption = { id: string; name: string; shop_type?: string }

const steps = ['Details', 'Price and stock', 'Photos', 'Review']

export function ProductWizard({ shops, defaultShopId = '' }: { shops: ShopOption[]; defaultShopId?: string }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  const [withVariants, setWithVariants] = useState(false)
  const [variantRows, setVariantRows] = useState([0])
  const [nextRow, setNextRow] = useState(1)
  const [tierRows, setTierRows] = useState([0])
  const [nextTier, setNextTier] = useState(1)
  const [selectedShopId, setSelectedShopId] = useState(defaultShopId)
  const selectedShop = shops.find(shop => shop.id === selectedShopId)
  function continueStep() {
    const section = formRef.current?.querySelectorAll('section')[step]
    const invalid = section ? Array.from(section.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea')).find(field => !field.checkValidity()) : null
    if (invalid) { invalid.reportValidity(); return }
    setStep(value => Math.min(steps.length-1,value+1))
  }

  return <form ref={formRef} action={perform} className="card form product-wizard">
    <input type="hidden" name="action" value="product"/>
    <input type="hidden" name="returnTo" value={'/create?type=product'+(defaultShopId ? '&shop='+defaultShopId : '')}/>
    <input type="hidden" name="has_variants" value={withVariants ? 'true' : 'false'}/>
    <div className="wizard-progress" aria-label="Product setup progress">
      {steps.map((label,index) => <button type="button" key={label} className={step === index ? 'selected' : ''} disabled={index > step} onClick={() => setStep(index)}>
        <span>{index+1}</span>{label}
      </button>)}
    </div>
    {!shops.length && <p role="alert" className="notice">Open a shop before adding products. <a className="shop-link" href="/create?type=shop">Create a shop ›</a></p>}
    <section hidden={step !== 0}>
      <h2>Product details</h2>
      <label>Shop<select name="shop" required value={selectedShopId} onChange={event => setSelectedShopId(event.target.value)} disabled={!shops.length}>
        <option value="" disabled>Select your shop</option>{shops.map(shop => <option value={shop.id} key={shop.id}>{displayShopName(shop.name)} · {shop.shop_type || 'retail'}</option>)}
      </select></label>
      <label>Product name<input name="title" required maxLength={180} placeholder="e.g. Chitenje fabric"/></label>
      <label>Category<input name="category" maxLength={60} placeholder="e.g. Fashion"/></label>
      <label>Description<textarea name="description" maxLength={3000} rows={4} placeholder="Describe the product for customers."/></label>
    </section>
    <section hidden={step !== 1}>
      <h2>Price and stock</h2>
      <label>Base price (MWK)<input name="price" type="number" min="1" max="1000000000" required/></label>
      <label>Sold by<input name="unit" maxLength={40} defaultValue="item" placeholder="item, kg, box, litre" required/></label>
      <label>Minimum order quantity<input name="min_order_qty" type="number" min="1" max="1000000000" defaultValue="1" required/></label>
      <label>Stock<input name="stock" type="number" min="0" max="1000000000" defaultValue="0" required/></label>
      <p className="muted">If you add options below, enter stock and a price for each option. Otherwise, set the product stock above.</p>
      <label className="check-row"><input type="checkbox" checked={withVariants} onChange={event => setWithVariants(event.target.checked)}/> This product has options such as size, color or pack size</label>
      {withVariants && <div className="product-variants">
        <h3>Options</h3>
        {variantRows.map((row,index) => <fieldset className="product-variant-row" key={row}>
          <legend>Option {index+1}</legend>
          <label>Option name<input name="variant_label" required maxLength={80} placeholder="e.g. Red · Medium"/></label>
          <label>Price (MWK)<input name="variant_price" type="number" min="1" max="1000000000" required/></label>
          <label>Stock<input name="variant_stock" type="number" min="0" max="1000000000" defaultValue="0" required/></label>
          {variantRows.length > 1 && <button type="button" className="small-link" onClick={() => setVariantRows(rows => rows.filter(value => value !== row))}>Remove option</button>}
        </fieldset>)}
        <button type="button" className="secondary" disabled={variantRows.length >= 20} onClick={() => { setVariantRows(rows => [...rows,nextRow]); setNextRow(row => row+1) }}>Add another option</button>
      </div>}
      <div className="product-variants"><h3>Bulk price breaks (optional)</h3>
        <p className="muted">A lower price applies automatically when a buyer orders that quantity.</p>
        {tierRows.map((row,index) => <fieldset className="product-variant-row" key={row}>
          <legend>Bulk price {index+1}</legend>
          <label>Minimum quantity<input name="tier_min_qty" type="number" min="2" max="1000000000"/></label>
          <label>Price per unit (MWK)<input name="tier_price" type="number" min="1" max="1000000000"/></label>
          {tierRows.length > 1 && <button type="button" className="small-link" onClick={() => setTierRows(rows => rows.filter(value => value !== row))}>Remove price break</button>}
        </fieldset>)}
        <button type="button" className="secondary" disabled={tierRows.length >= 20} onClick={() => { setTierRows(rows => [...rows,nextTier]); setNextTier(row => row+1) }}>Add bulk price</button>
      </div>
      {selectedShop?.shop_type === 'wholesale' && <div className="product-variants">
        <h3>Reselling</h3>
        <label className="check-row"><input type="checkbox" name="allow_resale"/> Allow other shops to resell this product</label>
        <label>Minimum resale price per unit (MWK, optional)<input name="min_resale_price" type="number" min="1" max="1000000000"/></label>
        <p className="muted">Resellers set their own retail price and choose whether to keep stock or order from you after a customer buys.</p>
      </div>}
    </section>
    <section hidden={step !== 2}>
      <h2>Product photos</h2>
      <p className="muted">Add up to eight clear photos. Each image is resized and limited to 150 KB.</p>
      <div className="product-photo-inputs">{Array.from({length:8},(_,index) => <PhotoInput key={index} name={'photo_'+index} maxDimension={1600} label={'Photo '+(index+1)+(index === 0 ? ' · cover' : ' · optional')}/>)}</div>
    </section>
    <section hidden={step !== 3}>
      <h2>Ready to publish?</h2>
      <p>The product will appear on your shop page after you publish it. You can add more products from your shop dashboard.</p>
      <p className="muted">Check the product name, shop, MWK price, stock and photos before publishing.</p>
    </section>
    <div className="row between">
      <button type="button" className="secondary" disabled={step === 0} onClick={() => setStep(value => Math.max(0,value-1))}>Back</button>
      {step < steps.length-1
        ? <button type="button" className="primary" disabled={!shops.length} onClick={continueStep}>Continue</button>
        : <button className="primary" disabled={!shops.length}>Publish product</button>}
    </div>
  </form>
}
