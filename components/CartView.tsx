'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { mergeGuestCartAction, setCartItemQtyAction } from '@/app/cart/actions'
import { EmptyState, money } from '@/components/UI'
import { clearGuestCart, readGuestCart, writeGuestCart } from '@/lib/guest-cart'
import { createClient } from '@/lib/supabase/browser'

export type CartDisplayItem = {
  productId: string
  title: string
  slug: string
  priceMwk: number
  availableStock: number
  qty: number
  imageUrl: string | null
  shopId: string
  shopName: string
  shopSlug: string
}

export function CartView({
  authenticated,
  initialItems,
  transactionFeeMwk,
  deliveryFeeMwk,
}: {
  authenticated: boolean
  initialItems: CartDisplayItem[]
  transactionFeeMwk: number
  deliveryFeeMwk: number
}) {
  const router = useRouter()
  const [items, setItems] = useState<CartDisplayItem[]>(initialItems)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [loadingGuest, setLoadingGuest] = useState(!authenticated)

  useEffect(() => {
    const guest = readGuestCart()
    if (authenticated && guest.length > 0) {
      void mergeGuestCartAction(guest).then(() => {
        clearGuestCart()
        router.refresh()
      })
      return
    }

    if (!authenticated) {
      if (guest.length === 0) {
        setLoadingGuest(false)
        return
      }
      const supabase = createClient()
      const ids = guest.map((g) => g.productId)
      void Promise.all([
        supabase
          .from('public_products')
          .select('id, shop_id, title, slug, price_mwk, available_stock')
          .in('id', ids),
        supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', ids)
          .order('sort_order'),
      ]).then(async ([prodRes, imgRes]) => {
        const prods = prodRes.data || []
        const shopIds = Array.from(new Set(prods.map((p) => p.shop_id)))
        const { data: shops } =
          shopIds.length > 0
            ? await supabase.from('public_shops').select('id, name, slug').in('id', shopIds)
            : { data: [] }

        const shopMap = new Map((shops || []).map((s) => [s.id, s]))
        const imgMap = new Map<string, string>()
        for (const img of imgRes.data || []) {
          if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, img.url)
        }

        const mapped: CartDisplayItem[] = guest
          .map((g) => {
            const p = prods.find((x) => x.id === g.productId)
            if (!p) return null
            const s = shopMap.get(p.shop_id)
            return {
              productId: p.id,
              title: p.title,
              slug: p.slug,
              priceMwk: Number(p.price_mwk),
              availableStock: p.available_stock,
              qty: Math.min(g.qty, Math.max(1, p.available_stock)),
              imageUrl: imgMap.get(p.id) || null,
              shopId: p.shop_id,
              shopName: s?.name || 'Shop',
              shopSlug: s?.slug || '',
            }
          })
          .filter((x): x is CartDisplayItem => x !== null)

        setItems(mapped)
        setLoadingGuest(false)
      })
    }
  }, [authenticated, router])

  async function changeQty(productId: string, nextQty: number) {
    setBusyId(productId)
    if (authenticated) {
      await setCartItemQtyAction(productId, nextQty)
      setItems((prev) =>
        nextQty <= 0
          ? prev.filter((i) => i.productId !== productId)
          : prev.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i))
      )
      router.refresh()
    } else {
      const nextList =
        nextQty <= 0
          ? items.filter((i) => i.productId !== productId)
          : items.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i))
      setItems(nextList)
      writeGuestCart(nextList.map((i) => ({ productId: i.productId, qty: i.qty })))
    }
    setBusyId(null)
  }

  if (loadingGuest) {
    return (
      <div className="card">
        <div className="skeleton" style={{ height: 22, width: '50%', marginBottom: 12 }} />
        <div className="skeleton" style={{ height: 64, width: '100%' }} />
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        message="Browse shops and add items to your cart to check out."
        actionHref="/"
        actionLabel="Browse shops"
      />
    )
  }

  // Group items by shop
  const byShop = new Map<string, { shopName: string; shopSlug: string; items: CartDisplayItem[] }>()
  for (const item of items) {
    const group = byShop.get(item.shopId) || {
      shopName: item.shopName,
      shopSlug: item.shopSlug,
      items: [],
    }
    group.items.push(item)
    byShop.set(item.shopId, group)
  }

  const itemsSubtotal = items.reduce((sum, i) => sum + i.priceMwk * i.qty, 0)
  const total = itemsSubtotal + transactionFeeMwk + deliveryFeeMwk

  return (
    <div className="form" style={{ gap: 16 }}>
      {Array.from(byShop.entries()).map(([shopId, group]) => (
        <div className="card form" key={shopId} style={{ gap: 12 }}>
          <div className="row between">
            <strong>{group.shopName}</strong>
            {group.shopSlug && (
              <Link className="small-link" href={`/s/${group.shopSlug}`}>
                Visit shop
              </Link>
            )}
          </div>

          {group.items.map((item) => (
            <div
              key={item.productId}
              className="row"
              style={{
                alignItems: 'center',
                gap: 12,
                paddingTop: 10,
                borderTop: '1px solid var(--ds-border)',
              }}
            >
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 10,
                  overflow: 'hidden',
                  background: 'var(--ds-surface-muted)',
                  flexShrink: 0,
                }}
              >
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                )}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/p/${item.slug}`} style={{ fontWeight: 700, display: 'block' }}>
                  {item.title}
                </Link>
                <div className="muted" style={{ fontSize: '0.84rem' }}>
                  {money(item.priceMwk)} each
                </div>
              </div>

              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="secondary"
                  style={{ width: 38, height: 38, padding: 0, minHeight: 38 }}
                  disabled={busyId === item.productId}
                  onClick={() => changeQty(item.productId, item.qty - 1)}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 700 }}>
                  {item.qty}
                </span>
                <button
                  type="button"
                  className="secondary"
                  style={{ width: 38, height: 38, padding: 0, minHeight: 38 }}
                  disabled={busyId === item.productId || item.qty >= item.availableStock}
                  onClick={() => changeQty(item.productId, item.qty + 1)}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>
      ))}

      <div className="card form" style={{ gap: 8 }}>
        <h2>Price Breakdown</h2>
        <div className="row between">
          <span>Items subtotal</span>
          <strong>{money(itemsSubtotal)}</strong>
        </div>
        <div className="row between">
          <span>Transaction fee (once per checkout)</span>
          <strong>{money(transactionFeeMwk)}</strong>
        </div>
        <div className="row between">
          <span>Delivery fee</span>
          <strong>{money(deliveryFeeMwk)}</strong>
        </div>
        <div
          className="row between"
          style={{ paddingTop: 8, borderTop: '1px solid var(--ds-border)', fontSize: '1.1rem' }}
        >
          <strong>Total</strong>
          <strong style={{ color: 'var(--ds-primary-text)' }}>{money(total)}</strong>
        </div>

        <div style={{ marginTop: 8 }}>
          {authenticated ? (
            <Link className="primary" style={{ width: '100%' }} href="/checkout">
              Proceed to checkout
            </Link>
          ) : (
            <Link className="primary" style={{ width: '100%' }} href="/auth?next=/cart">
              Sign in with Google to checkout
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
