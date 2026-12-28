'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const tabs = [
  { label: 'Home', href: '/', icon: '⌂' },
  { label: 'Explore', href: '/explore', icon: '▦' },
  { label: 'Sell', href: '/sell', icon: '+', isPlus: true },
  { label: 'Orders', href: '/orders', icon: '▤' },
  { label: 'Account', href: '/me', icon: '◎' },
]

export function Navigation() {
  const path = usePathname()

  return (
    <nav className="bottom" aria-label="Main navigation">
      {tabs.map((tab) => {
        const active = tab.href === '/' ? path === '/' : path.startsWith(tab.href)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`${tab.isPlus ? 'plus' : ''} ${active ? 'active' : ''}`.trim()}
          >
            <span>{tab.icon}</span>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
