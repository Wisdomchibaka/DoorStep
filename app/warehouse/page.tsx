import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Empty, Heading, ProductTile } from '@/components/UI'
import { catalog } from '@/lib/data'
import { createClient } from '@/lib/supabase/server'
import { marketplaceEnabled } from '@/lib/marketplace/config'

export const metadata = {
  title: 'DoorStep Warehouse',
  description: 'Browse DoorStep’s wholesale supply for people starting or growing a shop.'
}

export default async function Warehouse({ searchParams }: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const db = await createClient()
  const { data: shop, error } = await db.from('shop_storefront').select('id,name,location,story')
    .eq('slug','doorstep-warehouse').eq('status','published').maybeSingle()
  const result = shop ? await catalog({ shopId:shop.id, query:q }) : { products: [], error: false }

  return <Frame>
    <div className="crumb"><Link href="/shop">Shop</Link> › DoorStep Warehouse</div>
    <Heading title="DoorStep Warehouse" sub="Wholesale supply for people starting or growing a shop."/>
    {shop?.location && <p className="muted">{shop.location}</p>}
    <div className="row wrap"><Link className="secondary" href="/shop">Explore other shops</Link>
      {marketplaceEnabled() && <Link className="primary" href="/marketplace">Wholesale marketplace</Link>}
      {shop && <Link className="secondary" href={'/shops/'+shop.id}>Warehouse shop page</Link>}</div>
    <section><h2>Warehouse products</h2>
      <form className="search-form" action="/warehouse"><input name="q" defaultValue={q} placeholder="Search warehouse products"/>
        <button className="primary">Search</button></form>
      {error || result.error ? <Empty>Could not load warehouse products. Please try again.</Empty> :
        result.products.length ? <div className="product-grid">{result.products.map(product => <ProductTile key={product.id} product={product}/>)}</div> :
          <Empty>{q ? 'No matching warehouse products.' : 'Warehouse products will appear here when they are listed.'}</Empty>}
    </section>
    <p>Looking to sell your own products? <Link className="shop-link" href="/create?type=shop">Open a shop on DoorStep ›</Link></p>
  </Frame>
}
