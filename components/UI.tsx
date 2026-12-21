import Link from 'next/link'
import { perform } from '@/app/actions'

export const money = (n: number | string | null) => n === null ? '—' : 'MWK '+Number(n).toLocaleString('en-US')
export function Heading({ title, sub }: { title: string, sub?: string }) {
  return <div className="heading"><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card empty">{children}</div>
}
export function Action({ action, id, children, quantity, returnTo, secondary = false }: {
  action: string, id?: string, children: React.ReactNode, quantity?: boolean, returnTo?: string, secondary?: boolean
}) {
  return <form action={perform} className="inline-form">
    <input type="hidden" name="action" value={action}/>
    {id && <input type="hidden" name="id" value={id}/>}
    {returnTo && <input type="hidden" name="returnTo" value={returnTo}/>}
    {quantity && <input aria-label="Quantity" className="qty" type="number" name="quantity" min="1" max="999" defaultValue="1" required/>}
    <button className={secondary ? 'secondary' : 'primary'}>{children}</button>
  </form>
}
export function Photo({ src, label }: { src?: string | null, label: string }) {
  const safe = src && (src.startsWith('/images/') || /^https:\/\//i.test(src))
  return safe ? <img className="photo" src={src!} alt={label}/> :
    <div className="placeholder" aria-label={label}><span>▧</span></div>
}
export function ProductTile({ product }: { product: { id: string, title: string, price_mwk: number, photo?: string | null, min_order_qty?: number, unit?: string, listing_id?: string } }) {
  const href = product.listing_id ? '/products/'+product.id+'?listing='+product.listing_id : '/products/'+product.id
  return <Link className="product-tile" href={href}>
    <Photo src={product.photo} label={product.title}/>
    <div className="tile-copy"><strong>{product.title}</strong><b className="price">{money(product.price_mwk)}{product.min_order_qty && product.min_order_qty > 1 ? ` · min ${product.min_order_qty} ${product.unit || 'items'}` : ''}</b></div>
  </Link>
}
export function Badge({ type }: { type: string }) {
  const entry: Record<string, [string,string]> = {
    kabaza: ['KABAZA RIDE','teal'], car: ['INTERCITY LIFT','blue'], minibus: ['INTERCITY LIFT','blue'],
    truck_1t: ['CARGO LOAD','orange'], truck_2t: ['CARGO LOAD','orange'], truck_3t: ['CARGO LOAD','orange'],
    parcel: ['PARCEL','amber'], kabaza_ride: ['KABAZA RIDE','teal'], intercity_lift: ['INTERCITY LIFT','blue']
  }
  const [label, color] = entry[type] || ['CARGO LOAD','orange']
  return <span className={'badge '+color}>{label}</span>
}
