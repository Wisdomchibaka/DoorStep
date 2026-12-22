'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { mergeGuestBag, perform, removeBagItem, setBagQuantity } from '@/app/actions'
import { quoteGuestBag } from '@/app/bag-pricing'
import { money } from './UI'

export type BagItem = {
  id: string
  product_id: string
  title: string
  price_mwk: number
  photo: string | null
  qty: number
  variant_id?: string | null
  variant_label?: string | null
}

function BasketIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 4h3l2.2 11.1a2 2 0 0 0 2 1.6h8.1a2 2 0 0 0 1.9-1.5L22 7H6"/>
    <path d="m8 10 12.2-.4M8.8 13.1h10.5m-6-3.4.5 4.1m4.2-4.3-1.1 4.3"/>
    <circle cx="10" cy="20" r="1.25" fill="currentColor" stroke="none"/><circle cx="18" cy="20" r="1.25" fill="currentColor" stroke="none"/>
  </svg>
}

const STORAGE_KEY = 'doorstep-guest-bag-v1'
function readGuestItems(): BagItem[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter((row): row is BagItem => row && !row.listing_id && typeof row.product_id === 'string' && typeof row.title === 'string'
      && Number.isSafeInteger(row.price_mwk) && Number.isSafeInteger(row.qty) && row.qty > 0)
      .map(row => ({...row,variant_id:typeof row.variant_id === 'string' ? row.variant_id : null,variant_label:typeof row.variant_label === 'string' ? row.variant_label : null}))
  } catch { return [] }
}
function saveGuestItems(items: BagItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event('doorstep-bag-change'))
}
const sameItem = (left: BagItem,right: Pick<BagItem,'product_id'|'variant_id'>) =>
  left.product_id === right.product_id && (left.variant_id || null) === (right.variant_id || null)

export function AddToBag({ product, authenticated, returnTo, variants = [], minQuantity = 1, maxQuantity, compact = false }: {
  product: Omit<BagItem,'id'|'qty'>, authenticated: boolean, returnTo: string, variants?: Array<{id:string;label:string;price_mwk:number;stock:number}>, minQuantity?: number, maxQuantity?: number
  compact?: boolean
}) {
  const [added, setAdded] = useState(false)
  const [addError, setAddError] = useState('')
  const [variantId, setVariantId] = useState('')
  const selectedVariant = variants?.find(variant => variant.id === variantId)
  const availableVariants = variants
  const unavailable = maxQuantity !== undefined && maxQuantity < minQuantity
  const variantSelect = availableVariants.length > 0 && <label className="product-variant-select">Choose an option
    <select aria-label="Choose a product option" required value={variantId} onChange={event => setVariantId(event.target.value)}>
      <option value="">Select an option</option>{availableVariants.map(variant => <option key={variant.id} value={variant.id} disabled={variant.stock < 1}>{variant.label} · {money(variant.price_mwk)}{variant.stock < 1 ? ' · Out of stock' : ''}</option>)}
    </select>
  </label>
  if (authenticated) return <form action={perform} className="inline-form">
    <input type="hidden" name="action" value="cart"/><input type="hidden" name="id" value={product.product_id}/>
    <input type="hidden" name="returnTo" value={returnTo}/><input type="hidden" name="variant_id" value={variantId}/>
    {compact && <input type="hidden" name="quantity" value={minQuantity}/>}
    {variantSelect}
    {!compact && <label className="product-quantity">Quantity<input id="bag-quantity" aria-label="Quantity" className="qty" type="number" name="quantity" min={minQuantity} max={maxQuantity ?? 1000000000} defaultValue={minQuantity} required/></label>}
    <button className="primary" disabled={unavailable || availableVariants.length > 0 && !selectedVariant}>{compact ? 'Add to Cart' : 'Add to basket'}</button>
  </form>
  return <div className="inline-form">
    {variantSelect}
    {!compact && <label className="product-quantity">Quantity<input id="guest-bag-quantity" aria-label="Quantity" className="qty" type="number" min={minQuantity} max={maxQuantity ?? 1000000000} defaultValue={minQuantity} required/></label>}
    <button className="primary" onClick={event => {
      setAddError('')
      const input = compact ? null : event.currentTarget.parentElement?.querySelector('input[type="number"]') as HTMLInputElement | null
      if (input && !input.reportValidity()) return
      if (availableVariants.length && !selectedVariant) return
      const quantity = input ? Number(input.value) : minQuantity
      if (!Number.isSafeInteger(quantity) || quantity < minQuantity || quantity > (maxQuantity ?? 1000000000)) return
      const items = readGuestItems()
      const item = {...product,variant_id:selectedVariant?.id || null,variant_label:selectedVariant?.label || null,price_mwk:selectedVariant?.price_mwk ?? product.price_mwk}
      const current = items.find(row => sameItem(row,item))
      if (maxQuantity !== undefined && (current?.qty || 0)+quantity > maxQuantity) {
        setAddError(`Only ${maxQuantity} available.`)
        return
      }
      if (current) current.qty = Math.min(1000000000,current.qty+quantity)
      else items.push({ ...item, id:product.product_id+(selectedVariant ? ':'+selectedVariant.id : ''), qty: quantity })
      saveGuestItems(items); setAdded(true); window.setTimeout(() => setAdded(false),1800)
    }} disabled={unavailable || availableVariants.length > 0 && !selectedVariant}>{added ? 'Added' : compact ? 'Add to Cart' : 'Add to basket'}</button>
    {addError && <small role="alert" className="bag-add-error">{addError}</small>}
  </div>
}

export function Bag({ initialItems, authenticated, visible = true }: { initialItems: BagItem[], authenticated: boolean, visible?: boolean }) {
  const [items, setItems] = useState<BagItem[]>(initialItems)
  const [open, setOpen] = useState(false)
  const [undo, setUndo] = useState<BagItem | null>(null)
  const [guestQuote, setGuestQuote] = useState<{ key: string; prices: number[] | null; error?: string } | null>(null)
  const [quoteAttempt, setQuoteAttempt] = useState(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const router = useRouter()
  const guestLines = items.map(item => ({ productId: item.product_id, variantId: item.variant_id || null, quantity: item.qty }))
  const quoteKey = JSON.stringify(guestLines)
  useEffect(() => setItems(initialItems),[initialItems])
  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); return }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
      )).filter(element => element.getClientRects().length > 0)
      if (!controls.length) return
      const first = controls[0], last = controls[controls.length-1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
      triggerRef.current?.focus({ preventScroll: true })
    }
  },[open])
  useEffect(() => {
    if (!authenticated) {
      const sync = () => setItems(readGuestItems())
      sync(); window.addEventListener('doorstep-bag-change',sync)
      return () => window.removeEventListener('doorstep-bag-change',sync)
    }
    const guest = readGuestItems()
    if (!guest.length) return
    let cancelled = false
    mergeGuestBag(guest.map(item => ({productId:item.product_id,variantId:item.variant_id || null,quantity:item.qty}))).then(merged => {
      if (!cancelled && merged) { localStorage.removeItem(STORAGE_KEY); router.refresh() }
    })
    return () => { cancelled = true }
  },[authenticated,router])

  useEffect(() => {
    if (authenticated || !open || !items.length) return
    let cancelled = false
    const lines = items.map(item => ({ productId: item.product_id, variantId: item.variant_id || null, quantity: item.qty }))
    const key = JSON.stringify(lines)
    quoteGuestBag(lines).then(result => {
      if (!cancelled) setGuestQuote({ key, prices: result.prices, error: result.error })
    }).catch(() => {
      if (!cancelled) setGuestQuote({ key, prices: null, error: 'Could not refresh prices. Please try again.' })
    })
    return () => { cancelled = true }
  },[authenticated,open,items,quoteAttempt])

  if (!visible) return null
  const count = items.reduce((sum,item) => sum+item.qty,0)
  const activeQuote = guestQuote?.key === quoteKey ? guestQuote : null
  const subtotal = authenticated
    ? items.reduce((sum,item) => sum+item.qty*item.price_mwk,0)
    : activeQuote?.prices?.length === items.length
      ? items.reduce((sum,item,index) => sum+item.qty*activeQuote.prices![index],0)
      : null
  const changeQuantity = async (item: BagItem, quantity: number) => {
    if (quantity < 1 || quantity > 999) return
    if (authenticated) { await setBagQuantity(item.product_id,quantity,item.variant_id || null); router.refresh() }
    else { const next = items.map(row => sameItem(row,item) ? {...row,qty:quantity} : row); setGuestQuote(null); setItems(next); saveGuestItems(next) }
  }
  const remove = async (item: BagItem) => {
    setUndo(item); window.setTimeout(() => setUndo(current => current && sameItem(current,item) ? null : current),5000)
    if (authenticated) { await removeBagItem(item.product_id,item.variant_id || null); setItems(current => current.filter(row => !sameItem(row,item))); router.refresh() }
    else { const next = items.filter(row => !sameItem(row,item)); setGuestQuote(null); setItems(next); saveGuestItems(next) }
  }
  const restore = async () => {
    if (!undo) return
    if (authenticated) {
      const restored = await mergeGuestBag([{productId:undo.product_id,variantId:undo.variant_id || null,quantity:undo.qty}])
      if (!restored) return
      router.refresh()
    }
    else { const next = [...items,undo]; setGuestQuote(null); setItems(next); saveGuestItems(next) }
    setUndo(null)
  }
  return <>
    <button ref={triggerRef} className="bag-trigger" onClick={() => { setGuestQuote(null); setOpen(true) }} aria-label={`Open basket, ${count} ${count === 1 ? 'item' : 'items'}`} title="Basket">
      <BasketIcon className="basket-icon"/>{count > 0 && <b className="bag-count">{count > 99 ? '99+' : count}</b>}
    </button>
    {open && typeof document !== 'undefined' && createPortal(<div className="overlay bag-overlay" onClick={() => setOpen(false)}>
      <section ref={dialogRef} className="sheet bag-sheet" role="dialog" aria-modal="true" aria-label="Your basket" onClick={event => event.stopPropagation()}>
        <div className="bag-header">
          <div className="basket-header-handle"/>
          <div className="basket-header-row">
            <div className="basket-title-group"><span className="basket-title-icon"><BasketIcon/></span>
              <div className="basket-title-copy"><span className="basket-eyebrow">DOORSTEP CHECKOUT</span><h2>Your basket</h2><small>{count} {count === 1 ? 'item' : 'items'}</small></div>
            </div>
            <button ref={closeRef} className="basket-close" aria-label="Close basket" onClick={() => setOpen(false)}>×</button>
          </div>
        </div>
        {items.length ? <>
          <div className="basket-items-heading"><strong>Items</strong><span>{items.length} {items.length === 1 ? 'product' : 'products'}</span></div>
          <div className="bag-items">{items.map((item,index) => <article className="bag-item" key={item.id}>
            <Link className="bag-thumb" href={'/products/'+item.product_id} onClick={() => setOpen(false)}>{item.photo ? <img src={item.photo} alt=""/> : <span aria-hidden="true">▧</span>}</Link>
            <div className="bag-item-copy"><Link href={'/products/'+item.product_id} onClick={() => setOpen(false)}><strong>{item.title}</strong></Link>{item.variant_label && <small>{item.variant_label}</small>}<small>{authenticated ? money(item.price_mwk) : activeQuote?.prices ? money(activeQuote.prices[index]) : activeQuote?.error ? 'Price unavailable' : 'Calculating price…'}</small>
              <div className="row bag-controls"><button aria-label={`Decrease ${item.title} quantity`} disabled={item.qty <= 1} onClick={() => changeQuantity(item,item.qty-1)}>−</button><span>{item.qty}</span><button aria-label={`Increase ${item.title} quantity`} onClick={() => changeQuantity(item,item.qty+1)}>+</button><button className="bag-remove" onClick={() => remove(item)}>Remove</button></div>
            </div>
          </article>)}</div>
          <div className="bag-summary"><div className="row between bag-subtotal"><strong>Subtotal</strong><strong>{subtotal === null ? '—' : money(subtotal)}</strong></div>
          {activeQuote?.error && <p role="alert" className="notice">{activeQuote.error}{' '}
            <button className="secondary" onClick={() => { setGuestQuote(null); setQuoteAttempt(value => value+1) }}>Retry</button></p>}
          <p className="muted bag-note">Delivery is calculated at checkout.</p>
          {(authenticated || subtotal !== null) && <Link className="primary bag-checkout" href={authenticated ? '/cart' : '/auth?next=%2Fcart'} onClick={() => setOpen(false)}>{authenticated ? 'Continue to checkout' : 'Sign in to checkout'}</Link>}</div>
        </> : <div className="basket-empty">
          <span className="basket-empty-icon"><BasketIcon/></span><h3>Your basket is waiting</h3>
          <p>Browse local shops and add something you love.</p>
          <Link className="primary basket-browse" href="/shop" onClick={() => setOpen(false)}>Explore shops</Link>
        </div>}
        {undo && <p role="status" className="notice bag-undo">Basket item removed. <button onClick={restore}>Undo</button></p>}
      </section>
    </div>,document.body)}
  </>
}
