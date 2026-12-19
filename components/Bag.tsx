'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { mergeGuestBag, perform, removeBagItem, setBagQuantity } from '@/app/actions'
import { money } from './UI'

export type BagItem = {
  id: string
  product_id: string
  title: string
  price_mwk: number
  photo: string | null
  qty: number
}

const STORAGE_KEY = 'doorstep-guest-bag-v1'
function readGuestItems(): BagItem[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter((row): row is BagItem => row && typeof row.product_id === 'string' && typeof row.title === 'string'
      && Number.isSafeInteger(row.price_mwk) && Number.isSafeInteger(row.qty) && row.qty > 0)
  } catch { return [] }
}
function saveGuestItems(items: BagItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event('doorstep-bag-change'))
}

export function AddToBag({ product, authenticated, returnTo }: {
  product: Omit<BagItem,'id'|'qty'>, authenticated: boolean, returnTo: string
}) {
  const [added, setAdded] = useState(false)
  if (authenticated) return <form action={perform} className="inline-form">
    <input type="hidden" name="action" value="cart"/><input type="hidden" name="id" value={product.product_id}/>
    <input type="hidden" name="returnTo" value={returnTo}/>
    <label className="sr-only" htmlFor="bag-quantity">Quantity</label><input id="bag-quantity" aria-label="Quantity" className="qty" type="number" name="quantity" min="1" max="999" defaultValue="1" required/>
    <button className="primary">Add to bag</button>
  </form>
  return <div className="inline-form">
    <label className="sr-only" htmlFor="guest-bag-quantity">Quantity</label><input id="guest-bag-quantity" aria-label="Quantity" className="qty" type="number" min="1" max="999" defaultValue="1" required/>
    <button className="primary" onClick={event => {
      const input = event.currentTarget.parentElement?.querySelector('input') as HTMLInputElement | null
      if (!input?.reportValidity()) return
      const quantity = Number(input.value)
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999) return
      const items = readGuestItems()
      const current = items.find(item => item.product_id === product.product_id)
      if (current) current.qty = Math.min(999,current.qty+quantity)
      else items.push({ ...product, id: product.product_id, qty: Math.min(999,quantity) })
      saveGuestItems(items); setAdded(true); window.setTimeout(() => setAdded(false),1800)
    }}>{added ? 'Added' : 'Add to bag'}</button>
  </div>
}

export function Bag({ initialItems, authenticated, visible = true }: { initialItems: BagItem[], authenticated: boolean, visible?: boolean }) {
  const [items, setItems] = useState<BagItem[]>(initialItems)
  const [open, setOpen] = useState(false)
  const [undo, setUndo] = useState<BagItem | null>(null)
  const router = useRouter()
  useEffect(() => setItems(initialItems),[initialItems])
  useEffect(() => {
    if (!authenticated) {
      const sync = () => setItems(readGuestItems())
      sync(); window.addEventListener('doorstep-bag-change',sync)
      return () => window.removeEventListener('doorstep-bag-change',sync)
    }
    const guest = readGuestItems()
    if (!guest.length) return
    let cancelled = false
    mergeGuestBag(guest.map(item => ({productId:item.product_id,quantity:item.qty}))).then(merged => {
      if (!cancelled && merged) { localStorage.removeItem(STORAGE_KEY); router.refresh() }
    })
    return () => { cancelled = true }
  },[authenticated,router])

  if (!visible) return null
  const count = items.reduce((sum,item) => sum+item.qty,0)
  const subtotal = items.reduce((sum,item) => sum+item.qty*item.price_mwk,0)
  const changeQuantity = async (item: BagItem, quantity: number) => {
    if (quantity < 1 || quantity > 999) return
    if (authenticated) { await setBagQuantity(item.product_id,quantity); router.refresh() }
    else { const next = items.map(row => row.product_id === item.product_id ? {...row,qty:quantity} : row); setItems(next); saveGuestItems(next) }
  }
  const remove = async (item: BagItem) => {
    setUndo(item); window.setTimeout(() => setUndo(current => current?.product_id === item.product_id ? null : current),5000)
    if (authenticated) { await removeBagItem(item.product_id); setItems(current => current.filter(row => row.product_id !== item.product_id)); router.refresh() }
    else { const next = items.filter(row => row.product_id !== item.product_id); setItems(next); saveGuestItems(next) }
  }
  const restore = async () => {
    if (!undo) return
    if (authenticated) {
      const restored = await mergeGuestBag([{productId:undo.product_id,quantity:undo.qty}])
      if (!restored) return
      router.refresh()
    }
    else { const next = [...items,undo]; setItems(next); saveGuestItems(next) }
    setUndo(null)
  }
  return <>
    <button className="bag-trigger" onClick={() => setOpen(true)} aria-label={`Open bag, ${count} items`}>
      <span aria-hidden="true">▣</span><span>Bag</span>{count > 0 && <b className="bag-count">{count > 99 ? '99+' : count}</b>}
    </button>
    {open && <div className="overlay bag-overlay" onClick={() => setOpen(false)}>
      <section className="sheet bag-sheet" role="dialog" aria-modal="true" aria-label="Your bag" onClick={event => event.stopPropagation()}>
        <div className="handle"/><div className="row between"><div><h2>Your bag</h2><small>{count} {count === 1 ? 'item' : 'items'}</small></div><button className="secondary" onClick={() => setOpen(false)}>Close</button></div>
        {items.length ? <>
          <div className="bag-items">{items.map(item => <article className="bag-item" key={item.product_id}>
            <Link className="bag-thumb" href={'/products/'+item.product_id} onClick={() => setOpen(false)}>{item.photo ? <img src={item.photo} alt=""/> : <span aria-hidden="true">▧</span>}</Link>
            <div className="bag-item-copy"><Link href={'/products/'+item.product_id} onClick={() => setOpen(false)}><strong>{item.title}</strong></Link><small>{money(item.price_mwk)}</small>
              <div className="row bag-controls"><button aria-label={`Decrease ${item.title} quantity`} disabled={item.qty <= 1} onClick={() => changeQuantity(item,item.qty-1)}>−</button><span>{item.qty}</span><button aria-label={`Increase ${item.title} quantity`} onClick={() => changeQuantity(item,item.qty+1)}>+</button><button className="bag-remove" onClick={() => remove(item)}>Remove</button></div>
            </div>
          </article>)}</div>
          <div className="row between bag-subtotal"><strong>Subtotal</strong><strong>{money(subtotal)}</strong></div>
          <p className="muted bag-note">Delivery fee is calculated at checkout.</p>
          <Link className="primary bag-checkout" href={authenticated ? '/cart' : '/auth?next=%2Fcart'} onClick={() => setOpen(false)}>{authenticated ? 'Continue to checkout' : 'Sign in to checkout'}</Link>
        </> : <div className="empty bag-empty">Your bag is empty.<br/><Link className="shop-link" href="/shop" onClick={() => setOpen(false)}>Browse Shop ›</Link></div>}
        {undo && <p role="status" className="notice bag-undo">Item removed. <button onClick={restore}>Undo</button></p>}
      </section>
    </div>}
  </>
}
