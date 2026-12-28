export type GuestCartItem = {
  productId: string
  qty: number
}

const GUEST_CART_KEY = 'doorstep-guest-cart-v2'

export function readGuestCart(): GuestCartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_CART_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is GuestCartItem =>
        x && typeof x.productId === 'string' && Number.isInteger(x.qty) && x.qty > 0
    )
  } catch {
    return []
  }
}

export function writeGuestCart(items: GuestCartItem[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event('doorstep-cart-updated'))
}

export function addToGuestCart(productId: string, qty = 1) {
  const items = readGuestCart()
  const existing = items.find((i) => i.productId === productId)
  if (existing) {
    existing.qty = Math.min(100, existing.qty + qty)
  } else {
    items.push({ productId, qty: Math.min(100, Math.max(1, qty)) })
  }
  writeGuestCart(items)
}

export function clearGuestCart() {
  if (typeof window === 'undefined') return
  localStorage.removeItem(GUEST_CART_KEY)
  window.dispatchEvent(new Event('doorstep-cart-updated'))
}
