import Link from 'next/link'
import { Navigation } from './Navigation'
import { Bag, type BagItem } from './Bag'
import { InstallAppBanner } from './InstallAppBanner'
import { createClient } from '@/lib/supabase/server'

export async function Frame({ children, full = false }: { children: React.ReactNode, full?: boolean }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let bagItems: BagItem[] = []
  if (user && !full) {
    const { data: cart } = await supabase.from('cart_items').select('id,product_id,variant_id,qty').eq('user_id',user.id)
    const productIds = [...new Set((cart || []).map(item => item.product_id))]
    if (productIds.length) {
      const [{ data: products },{ data: photos },{ data: variants },{ data: prices }] = await Promise.all([
        supabase.from('products').select('id,title,price_mwk,stock').in('id',productIds),
        supabase.from('product_photos').select('product_id,url').in('product_id',productIds).order('sort_order'),
        supabase.from('product_variants').select('id,product_id,label,price_mwk,stock').in('product_id',productIds),
        supabase.from('product_catalog_prices').select('product_id,variant_id,price_mwk').in('product_id',productIds)
      ])
      bagItems = (cart || []).flatMap(item => {
        const product = products?.find(row => row.id === item.product_id)
        const variant = variants?.find(row => row.id === item.variant_id && row.product_id === item.product_id)
        const price = prices?.find(row => row.product_id === item.product_id && (row.variant_id || null) === (item.variant_id || null))
        return product ? [{id:item.id,product_id:item.product_id,variant_id:item.variant_id,variant_label:variant?.label || null,title:product.title,price_mwk:Number(price?.price_mwk ?? variant?.price_mwk ?? product.price_mwk),stock:Number(variant?.stock ?? product.stock),photo:photos?.find(photo => photo.product_id === item.product_id)?.url || null,qty:item.qty}] : []
      })
    }
  }
  return <div className={'shell '+(full ? 'full' : '')}>
    <header className="top"><Link className="brand" href="/shop">Doorstep<span>·</span></Link>
      <div className="row"><Link className="round" href="/search" aria-label="Search">⌕</Link>
      <Bag initialItems={bagItems} authenticated={Boolean(user)} visible={!full}/>
      {!user && <Link className="small-link" href="/auth">Sign in</Link>}</div>
    </header>
    <main className="content"><InstallAppBanner/>{children}</main>
    <footer className="company-footer">Doorstep Technologies · <Link href="/privacy">Privacy policy</Link></footer>
    {!full && <Navigation/>}
  </div>
}
