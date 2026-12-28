'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  quickUpdatePriceAction,
  softDeleteProductAction,
  toggleProductVisibilityAction,
} from '@/app/sell/actions'
import { SubmitButton } from '@/components/SubmitButton'
import { Badge, money } from '@/components/UI'

export type SellerProduct = {
  id: string
  title: string
  price_mwk: number
  stock: number
  unit: string
  status: 'draft' | 'active' | 'hidden'
  categoryName: string | null
  imageUrl: string | null
}

export function SellerProductCard({
  product,
  lowStockThreshold,
}: {
  product: SellerProduct
  lowStockThreshold: number
}) {
  const [editingPrice, setEditingPrice] = useState(false)
  const [priceInput, setPriceInput] = useState(String(product.price_mwk))
  const [displayPrice, setDisplayPrice] = useState(product.price_mwk)
  const [savingPrice, setSavingPrice] = useState(false)
  const [priceError, setPriceError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function savePrice() {
    setPriceError('')
    const parsed = Math.round(Number(priceInput))
    if (!Number.isFinite(parsed) || parsed < 1) {
      setPriceError('Enter a valid whole MK price.')
      return
    }
    setSavingPrice(true)
    const res = await quickUpdatePriceAction(product.id, parsed)
    setSavingPrice(false)
    if (res.error) {
      setPriceError(res.error)
      return
    }
    setDisplayPrice(parsed)
    setEditingPrice(false)
  }

  return (
    <div className="card form" style={{ gap: 12 }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: 12,
            overflow: 'hidden',
            background: 'var(--ds-surface-muted)',
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span className="muted" style={{ fontSize: '0.75rem' }}>
              No photo
            </span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row between wrap" style={{ gap: 6 }}>
            <strong style={{ overflowWrap: 'anywhere' }}>{product.title}</strong>
            <Badge tone={product.status === 'active' ? 'green' : 'amber'}>
              {product.status === 'active' ? 'Visible' : 'Hidden'}
            </Badge>
          </div>
          <div className="muted" style={{ fontSize: '0.85rem', marginTop: 4 }}>
            {money(displayPrice)} / {product.unit} · {product.stock} left
            {product.stock <= lowStockThreshold ? ' (Low)' : ''}
            {product.categoryName ? ` · ${product.categoryName}` : ''}
          </div>
        </div>
      </div>

      {/* 2-tap price edit */}
      {editingPrice ? (
        <div className="form" style={{ gap: 8 }}>
          <div className="row">
            <input
              type="number"
              min={1}
              step={1}
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              aria-label="New price in MK"
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="primary"
              disabled={savingPrice}
              onClick={savePrice}
            >
              {savingPrice ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditingPrice(false)
                setPriceInput(String(displayPrice))
                setPriceError('')
              }}
            >
              Cancel
            </button>
          </div>
          {priceError && <small style={{ color: 'var(--ds-danger-ink)' }}>{priceError}</small>}
        </div>
      ) : (
        <div className="row wrap" style={{ gap: 8 }}>
          <button
            type="button"
            className="secondary"
            onClick={() => setEditingPrice(true)}
          >
            Edit price
          </button>
          <Link className="secondary" href={`/sell/products/${product.id}`}>
            Edit details
          </Link>
          <form action={toggleProductVisibilityAction}>
            <input type="hidden" name="product_id" value={product.id} />
            <input
              type="hidden"
              name="next_status"
              value={product.status === 'active' ? 'hidden' : 'active'}
            />
            <SubmitButton className="secondary" pendingLabel="Updating…">
              {product.status === 'active' ? 'Hide' : 'Show'}
            </SubmitButton>
          </form>
          {!confirmDelete && (
            <button
              type="button"
              className="danger"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </button>
          )}
        </div>
      )}

      {confirmDelete && (
        <div className="notice error row between wrap">
          <span>Delete &ldquo;{product.title}&rdquo;? Old orders keep this item.</span>
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="secondary"
              onClick={() => setConfirmDelete(false)}
            >
              Keep
            </button>
            <form action={softDeleteProductAction}>
              <input type="hidden" name="product_id" value={product.id} />
              <SubmitButton className="danger" pendingLabel="Deleting…">
                Confirm delete
              </SubmitButton>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
