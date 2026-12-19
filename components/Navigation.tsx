'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

const tabs = [['Shop','/shop','▦'],['Travel','/travel','↗'],['+','','+'],['Orders','/orders','▤'],['Me','/me','◯']]
export function Navigation({ marketplace = false }: { marketplace?: boolean }) {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  return <>
    <nav className="bottom" aria-label="Main navigation">
      {tabs.map(([label, href, icon]) => href
        ? <Link key={label} href={href} className={path === href ? 'active' : ''}><span>{icon}</span>{label}</Link>
        : <button key={label} className="plus" onClick={() => setOpen(true)} aria-label="Create"><span>{icon}</span></button>)}
    </nav>
    {open && <div className="overlay" onClick={() => setOpen(false)}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Create" onClick={e => e.stopPropagation()}>
        <div className="handle"/><div className="row"><h2>Create</h2><button onClick={() => setOpen(false)}>Close</button></div>
        {[['Add product','product'],['Open a shop','shop'],['List a vehicle','vehicle'],['Request a ride/parcel/cargo','request']].map(([name, type]) =>
          <Link className="sheet-link" key={type} href={'/create?type='+type} onClick={() => setOpen(false)}>{name} <span>›</span></Link>)}
        {marketplace && <Link className="sheet-link" href="/marketplace" onClick={() => setOpen(false)}>Source stock <span>›</span></Link>}
      </section>
    </div>}
  </>
}
