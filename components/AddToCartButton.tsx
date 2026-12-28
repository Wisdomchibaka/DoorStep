'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { addToGuestCart } from '@/lib/guest-cart'
import { addToCartAction } from '@/app/cart/actions'

export function AddToCartButton({
  productId,
  availableStock,
  authenticated,
}: {
  productId: string
  availableStock: number
  authenticated: boolean
}) {
  const router = useRouter()
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(false)
  const [error, setError] = useState('')

  const outOfStock = availableStock < 1

  async function handleAdd() {
    if (outOfStock || busy) return
    setError('')
    setBusy(true)
    try {
      if (authenticated) {
        const res = await addToCartAction(productId, qty)
        if (res.error) {
          setError(res.error)
          return
        }
        router.refresh()
      } else {
        addToGuestCart(productId, qty)
      }
      setAdded(true)
      window.setTimeout(() => setAdded(false), 2200)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 10 }}>
        <label style={{ width: 90 }}>
          <span className="sr-only">Quantity</span>
          <input
            type="number"
            min={1}
            max={Math.max(1, availableStock)}
            value={qty}
            disabled={outOfStock}
            onChange={(e) => setQty(Math.max(1, Math.min(availableStock || 1, Number(e.target.value) || 1)))}
          />
        </label>
        <button
          type="button"
          className="primary"
          style={{ flex: 1 }}
          disabled={outOfStock || busy}
          onClick={handleAdd}
        >
          {outOfStock ? 'Out of stock' : busy ? 'Adding…' : added ? 'Added to cart ✓' : 'Add to cart'}
        </button>
      </div>

      {added && (
        <div className="row between wrap" style={{ gap: 8 }}>
          <small style={{ color: 'var(--ds-primary-dark)', fontWeight: 700 }}>
            In your cart. Ready to check out?
          </small>
          <Link className="small-link" href="/cart">
            Go to cart →
          </Link>
        </div>
      )}

      {error && <p className="notice error">{error}</p>}
    </div>
  )
}
