'use client'

import { useState } from 'react'
import { marketAction } from '@/app/marketplace/actions'

type Props = {
  offer: string; requestKey: string; minimum: number; price: number; delivery: number
  pack: string; units: number; available: number
  tiers: Array<{ min_packs: number; price_mwk: number }>
  shops: Array<{ id: string; name: string }>
}
export function MarketPurchaseForm({ offer, requestKey, minimum, price, delivery, pack, units, available, tiers, shops }: Props) {
  const [quantity,setQuantity] = useState(minimum)
  const tier = [...tiers].sort((a,b) => b.min_packs-a.min_packs).find(row => quantity >= row.min_packs)
  const unitPrice = tier?.price_mwk ?? price
  const money = (value: number) => 'MWK '+value.toLocaleString('en-US')
  if (!shops.length) return <p className="muted">Open a retail shop to purchase this offer.</p>
  return <form action={marketAction} className="form">
    <input type="hidden" name="action" value="purchase"/>
    <input type="hidden" name="offer" value={offer}/>
    <input type="hidden" name="key" value={requestKey}/>
    <input type="hidden" name="expected_price" value={unitPrice}/>
    <input type="hidden" name="expected_delivery" value={delivery}/>
    <label>Receiving shop<select name="shop" required defaultValue=""><option value="" disabled>Select your shop</option>
      {shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}</select></label>
    <label>Number of {pack}s<input name="packs" type="number" min={minimum} max={Math.min(available,1_000_000)}
      value={quantity} onChange={event => setQuantity(Number(event.target.value))} required/></label>
    <p>{(quantity*units).toLocaleString('en-US')} base units · {money(unitPrice)} per {pack}</p>
    <p>Delivery {money(delivery)} · <strong>Total {money(quantity*unitPrice+delivery)}</strong></p>
    <button className="primary" disabled={quantity<minimum || quantity>available}>Place wholesale order</button>
  </form>
}
