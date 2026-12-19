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
    const { data: cart } = await supabase.from('cart_items').select('id,product_id,qty').eq('user_id',user.id)
    const productIds = [...new Set((cart || []).map(item => item.product_id))]
    if (productIds.length) {
      const [{ data: products },{ data: photos }] = await Promise.all([
        supabase.from('products').select('id,title,price_mwk').in('id',productIds),
        supabase.from('product_photos').select('product_id,url').in('product_id',productIds).order('sort_order')
      ])
      bagItems = (cart || []).flatMap(item => {
        const product = products?.find(row => row.id === item.product_id)
        return product ? [{id:item.id,product_id:item.product_id,title:product.title,price_mwk:Number(product.price_mwk),photo:photos?.find(photo => photo.product_id === item.product_id)?.url || null,qty:item.qty}] : []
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
