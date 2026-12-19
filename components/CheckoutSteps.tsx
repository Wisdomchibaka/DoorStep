'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { placeCheckoutOrder } from '@/app/checkout/actions'
import type { CheckoutLine } from '@/lib/checkout-quote'
import { money } from '@/components/UI'

export function CheckoutSteps({ shopId, shopName, lines, subtotal, quote, checkoutKey }: {
  shopId:string; shopName:string; lines:CheckoutLine[]; subtotal:number; quote:string; checkoutKey:string
}) {
  const [step,setStep] = useState(0), [address,setAddress] = useState(''), [addressError,setAddressError] = useState('')
  const [result,action,pending] = useActionState(placeCheckoutOrder,{error:''})
  const steps = ['Delivery','Payment','Review']
  return <>
    <ol className="checkout-progress" aria-label="Checkout steps">{steps.map((name,index) =>
      <li key={name} aria-current={index === step ? 'step' : undefined} className={index === step ? 'selected' : ''}><span>{index+1}</span>{name}</li>)}</ol>
    <form action={action} className="card form checkout-form">
      <input type="hidden" name="shop" value={shopId}/><input type="hidden" name="key" value={checkoutKey}/>
      <input type="hidden" name="quote" value={quote}/><input type="hidden" name="address" value={address}/>
      {step === 0 && <><h2>Delivery</h2><p>Order from {shopName}.</p>
        <label>Delivery address<textarea value={address} onChange={event => {setAddress(event.target.value); setAddressError('')}} maxLength={500} placeholder="Area, street and a nearby landmark"/></label>
        {addressError && <p className="notice" role="alert">{addressError}</p>}
        <p className="muted">The courier delivery fee is confirmed after the receipt is checked.</p>
        <button type="button" className="primary" onClick={() => {
          if (address.trim().length < 3) {setAddressError('Enter a delivery address to continue.'); return}
          setStep(1)
        }}>Continue to payment</button></>}
      {step === 1 && <><h2>Payment</h2><label className="checkout-option"><input type="radio" name="payment" value="pay_on_delivery" defaultChecked/> Pay on delivery</label>
        <p className="muted">Pay when your order is delivered.</p><div className="row wrap"><button type="button" className="secondary" onClick={() => setStep(0)}>Back</button>
          <button type="button" className="primary" onClick={() => setStep(2)}>Review order</button></div></>}
      {step === 2 && <><h2>Review order</h2><p><strong>{shopName}</strong></p>
        <div className="checkout-summary">{lines.map(line => <div className="row between" key={line.id}><span>{line.title}{line.variantLabel ? ' · '+line.variantLabel : ''} × {line.quantity}</span><strong>{money(line.unitPrice*line.quantity)}</strong></div>)}
          <div className="row between"><span>Product subtotal</span><strong>{money(subtotal)}</strong></div>
          <div className="row between"><span>Delivery fee</span><span>Pending courier confirmation</span></div>
        </div><p className="muted">The final total will include the approved delivery fee.</p>
        <p><strong>Delivery address</strong><br/>{address}</p><p><strong>Payment</strong><br/>Pay on delivery</p>
        {result.error && <p className="notice" role="alert">{result.error} <Link className="small-link" href="/cart">View bag</Link></p>}
        <div className="row wrap"><button type="button" className="secondary" onClick={() => setStep(1)}>Back</button>
          <button className="primary" disabled={pending}>{pending ? 'Placing order…' : 'Confirm order'}</button></div></>}
    </form>
    <Link className="small-link" href="/cart">Return to bag</Link>
  </>
}
