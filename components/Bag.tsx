'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { mergeGuestBag, perform, removeBagItem, setBagQuantity } from '@/app/actions'
import { money } from './UI'

export type BagItem = {
  id: string
  product_id: string
  title: string
  price_mwk: number
  photo: string | null
  qty: number
  stock?: number
  variant_id?: string | null
  variant_label?: string | null
}

const STORAGE_KEY = 'doorstep-guest-bag-v1'
function readGuestItems(): BagItem[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter((row): row is BagItem => row && typeof row.product_id === 'string' && typeof row.title === 'string'
      && Number.isSafeInteger(row.price_mwk) && Number.isSafeInteger(row.qty) && row.qty > 0)
      .map(row => ({...row,variant_id:typeof row.variant_id === 'string' ? row.variant_id : null,variant_label:typeof row.variant_label === 'string' ? row.variant_label : null}))
  } catch { return [] }
}
function saveGuestItems(items: BagItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event('doorstep-bag-change'))
}
const sameItem = (left: BagItem,right: Pick<BagItem,'product_id'|'variant_id'>) => left.product_id === right.product_id && (left.variant_id || null) === (right.variant_id || null)

export function AddToBag({ product, authenticated, returnTo, stock, variants = [] }: {
  product: Omit<BagItem,'id'|'qty'>, authenticated: boolean, returnTo: string, stock: number, variants?: Array<{id:string;label:string;price_mwk:number;stock:number}>
}) {
  const [message, setMessage] = useState('')
  const [variantId, setVariantId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const selectedVariant = variants?.find(variant => variant.id === variantId)
  const available = variants.length ? selectedVariant?.stock || 0 : stock
  const limit = Math.min(999, Math.max(0, available))
  const availableVariants = variants
  const variantSelect = availableVariants.length > 0 && <label className="product-variant-select">Choose an option
    <select aria-label="Choose a product option" required value={variantId} onChange={event => {setVariantId(event.target.value); setQuantity(1); setMessage('')}}>
      <option value="">Select an option</option>{availableVariants.map(variant => <option key={variant.id} value={variant.id} disabled={variant.stock < 1}>{variant.label} · {money(variant.price_mwk)}{variant.stock < 1 ? ' · Out of stock' : ''}</option>)}
    </select>
  </label>
  const quantityInput = <label className="purchase-quantity">Quantity<input aria-label="Quantity" className="qty" type="number" name="quantity" min="1" max={limit || 1} value={quantity} onChange={event => setQuantity(Number(event.target.value))} required/></label>
  const purchaseInfo = <div className="purchase-info" aria-live="polite">
    {selectedVariant && <strong>{money(selectedVariant.price_mwk)}</strong>}
    {variants.length && !selectedVariant ? 'Select an option to see availability.' : available > 0 ? `${available} in stock` : 'Out of stock'}
  </div>
  if (authenticated) return <div className="product-purchase">{purchaseInfo}<form action={perform} className="inline-form wrap">
    <input type="hidden" name="action" value="cart"/><input type="hidden" name="id" value={product.product_id}/>
    <input type="hidden" name="returnTo" value={returnTo}/><input type="hidden" name="variant_id" value={variantId}/>
    {variantSelect}
    {quantityInput}<button className="primary" disabled={!limit || quantity < 1 || quantity > limit}>Add to bag</button>
  </form></div>
  return <div className="product-purchase">{purchaseInfo}<div className="inline-form wrap">
    {variantSelect}
    {quantityInput}
    <button className="primary" onClick={() => {
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > limit) return
      const items = readGuestItems()
      const item = {...product,variant_id:selectedVariant?.id || null,variant_label:selectedVariant?.label || null,price_mwk:selectedVariant?.price_mwk ?? product.price_mwk,stock:limit}
      const current = items.find(row => sameItem(row,item))
      if ((current?.qty || 0)+quantity > limit) {setMessage('Your bag already contains the available quantity.'); return}
      if (current) current.qty += quantity
      else items.push({ ...item, id: product.product_id+(selectedVariant ? ':'+selectedVariant.id : ''), qty:quantity })
      saveGuestItems(items); setMessage('Added to your bag.')
    }} disabled={!limit || quantity < 1 || quantity > limit}>Add to bag</button>
  </div>{message && <p role="status" className="notice">{message}</p>}</div>
}

export function Bag({ initialItems, authenticated, visible = true }: { initialItems: BagItem[], authenticated: boolean, visible?: boolean }) {
  const [items, setItems] = useState<BagItem[]>(initialItems)
  const [open, setOpen] = useState(false)
  const [undo, setUndo] = useState<BagItem | null>(null)
  const [bagMessage, setBagMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  useEffect(() => setItems(initialItems),[initialItems])
  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event:KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown',closeOnEscape)
    return () => window.removeEventListener('keydown',closeOnEscape)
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
      if (!cancelled && !merged) setBagMessage('Some guest items could not be added. Check availability in your bag.')
    })
    return () => { cancelled = true }
  },[authenticated,router])

  if (!visible) return null
  const count = items.reduce((sum,item) => sum+item.qty,0)
  const subtotal = items.reduce((sum,item) => sum+item.qty*item.price_mwk,0)
  const changeQuantity = async (item: BagItem, quantity: number) => {
    if (busy || quantity < 1 || quantity > Math.min(999,item.stock ?? 999)) return
    setBagMessage('')
    if (authenticated) {
      setBusy(true)
      try {
        if (await setBagQuantity(item.product_id,quantity,item.variant_id || null)) {setItems(current => current.map(row => sameItem(row,item) ? {...row,qty:quantity} : row)); router.refresh()}
        else setBagMessage('Could not update quantity. Check the available stock.')
      } catch { setBagMessage('Could not update your bag. Please try again.') } finally {setBusy(false)}
    }
    else { const next = items.map(row => sameItem(row,item) ? {...row,qty:quantity} : row); setItems(next); saveGuestItems(next) }
  }
  const remove = async (item: BagItem) => {
    if (busy) return
    setBagMessage('')
    if (authenticated) {
      setBusy(true)
      try {
        if (!await removeBagItem(item.product_id,item.variant_id || null)) {setBagMessage('Could not remove the item. Please try again.'); return}
        setItems(current => current.filter(row => !sameItem(row,item))); router.refresh()
      } catch {setBagMessage('Could not remove the item. Please try again.'); return} finally {setBusy(false)}
    }
    else { const next = items.filter(row => !sameItem(row,item)); setItems(next); saveGuestItems(next) }
    setUndo(item); window.setTimeout(() => setUndo(current => current && sameItem(current,item) ? null : current),5000)
  }
  const restore = async () => {
    if (!undo) return
    if (authenticated) {
      const restored = await mergeGuestBag([{productId:undo.product_id,variantId:undo.variant_id || null,quantity:undo.qty}])
      if (!restored) {setBagMessage('Could not restore this item. Check its availability.'); return}
      router.refresh()
    }
    else { const next = [...items,undo]; setItems(next); saveGuestItems(next) }
    setUndo(null)
  }
  return <>
    <button className="bag-trigger" onClick={() => setOpen(true)} aria-label={`Open bag, ${count} items`}>
      <span aria-hidden="true">▣</span><span>Bag</span>{count > 0 && <b className="bag-count">{count > 99 ? '99+' : count}</b>}
    </button>
    {open && typeof document !== 'undefined' && createPortal(<div className="overlay bag-overlay" onClick={() => setOpen(false)}>
      <section className="sheet bag-sheet" role="dialog" aria-modal="true" aria-label="Your bag" onClick={event => event.stopPropagation()}>
        <div className="handle"/><div className="row between"><div><h2>Your bag</h2><small>{count} {count === 1 ? 'item' : 'items'}</small></div><button className="secondary" onClick={() => setOpen(false)}>Close</button></div>
        {items.length ? <>
          <div className="bag-items">{items.map(item => <article className="bag-item" key={item.id}>
            <Link className="bag-thumb" href={'/products/'+item.product_id} onClick={() => setOpen(false)}>{item.photo ? <img src={item.photo} alt=""/> : <span aria-hidden="true">▧</span>}</Link>
          <div className="bag-item-copy"><Link href={'/products/'+item.product_id} onClick={() => setOpen(false)}><strong>{item.title}</strong></Link>{item.variant_label && <small>{item.variant_label}</small>}<small>{money(item.price_mwk)}</small>
              <div className="row bag-controls"><button aria-label={`Decrease ${item.title} quantity`} disabled={busy || item.qty <= 1} onClick={() => changeQuantity(item,item.qty-1)}>−</button><span>{item.qty}</span><button aria-label={`Increase ${item.title} quantity`} disabled={busy || item.qty >= Math.min(999,item.stock ?? 999)} onClick={() => changeQuantity(item,item.qty+1)}>+</button><button className="bag-remove" disabled={busy} onClick={() => remove(item)}>Remove</button></div>
            </div>
          </article>)}</div>
          <div className="row between bag-subtotal"><strong>Subtotal</strong><strong>{money(subtotal)}</strong></div>
          <p className="muted bag-note">Delivery fee is confirmed after the courier receipt is checked.</p>
          <Link className="primary bag-checkout" href={authenticated ? '/cart' : '/auth?next=%2Fcart'} onClick={() => setOpen(false)}>{authenticated ? 'Continue to checkout' : 'Sign in to checkout'}</Link>
        </> : <div className="empty bag-empty">Your bag is empty.<br/><Link className="shop-link" href="/shop" onClick={() => setOpen(false)}>Browse Shop ›</Link></div>}
        {bagMessage && <p role="alert" className="notice">{bagMessage}</p>}
        {undo && <p role="status" className="notice bag-undo">Item removed. <button onClick={restore}>Undo</button></p>}
      </section>
    </div>,document.body)}
  </>
}
