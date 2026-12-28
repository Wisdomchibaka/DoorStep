'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BasketIcon } from '@/components/UI'
import { readGuestCart } from '@/lib/guest-cart'

export function CartBadgeLink({
  authenticated,
  serverCount,
}: {
  authenticated: boolean
  serverCount: number
}) {
  const [guestCount, setGuestCount] = useState(0)

  useEffect(() => {
    if (authenticated) return
    const sync = () => {
      const items = readGuestCart()
      setGuestCount(items.reduce((sum, i) => sum + i.qty, 0))
    }
    sync()
    window.addEventListener('doorstep-cart-updated', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('doorstep-cart-updated', sync)
      window.removeEventListener('storage', sync)
    }
  }, [authenticated])

  const count = authenticated ? serverCount : guestCount

  return (
    <Link className="bag-trigger" href="/cart" aria-label={`Cart (${count} items)`}>
      <BasketIcon className="basket-icon" />
      {count > 0 && <span className="bag-count">{count}</span>}
    </Link>
  )
}
