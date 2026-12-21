import Link from 'next/link'
import { Navigation } from './Navigation'
import { Bag, type BagItem } from './Bag'
import { InstallAppBanner } from './InstallAppBanner'
import { createClient } from '@/lib/supabase/server'
import { quoteLines } from '@/lib/pricing'
import { marketplaceEnabled } from '@/lib/marketplace/config'
import type { User } from '@supabase/supabase-js'

export async function Frame({ children, full = false, searchValue = '', searchAction = '/search', searchPlaceholder = 'Search products and shops', searchCategory = '', initialUser }: {
  children: React.ReactNode
  full?: boolean
  searchValue?: string
  searchAction?: string
  searchPlaceholder?: string
  searchCategory?: string
  initialUser?: User | null
}) {
  const supabase = await createClient()
  const user = initialUser === undefined ? (await supabase.auth.getUser()).data.user : initialUser
  let bagItems: BagItem[] = []
  if (user && !full) {
    const { data: cart } = await supabase.from('cart_items').select('id,product_id,variant_id,market_listing_id,qty').eq('user_id',user.id)
    const productIds = [...new Set((cart || []).filter(item => !item.market_listing_id).map(item => item.product_id))]
    const listingIds = [...new Set((cart || []).flatMap(item => item.market_listing_id ? [item.market_listing_id] : []))]
    if (cart?.length) {
      const [{ data: products },{ data: photos },{ data: variants },{ data: retailListings }] = await Promise.all([
        productIds.length ? supabase.from('products').select('id,title,price_mwk,shop_id').in('id',productIds) : Promise.resolve({data:[]}),
        supabase.from('product_photos').select('product_id,url').in('product_id',[...new Set(cart.map(item => item.product_id))]).order('sort_order'),
        productIds.length ? supabase.from('product_variants').select('id,product_id,label,price_mwk').in('product_id',productIds) : Promise.resolve({data:[]}),
        listingIds.length ? supabase.from('stage_d_retail_listings').select('listing_id,product_id,title,shop_id,retail_price_mwk').in('listing_id',listingIds) : Promise.resolve({data:[]})
      ])
      const regularLines = (cart || []).filter(item => !item.market_listing_id).flatMap(item => {
        const product = products?.find(row => row.id === item.product_id)
        const variant = variants?.find(row => row.id === item.variant_id && row.product_id === item.product_id)
        return product ? [{id:item.id,productId:product.id,shopId:product.shop_id,basePrice:variant?.price_mwk ?? product.price_mwk,quantity:item.qty}] : []
      })
      const marketLines = (cart || []).flatMap(item => {
        const listing = retailListings?.find(row => row.listing_id === item.market_listing_id && row.product_id === item.product_id)
        return listing ? [{id:item.id,productId:listing.product_id,shopId:listing.shop_id,basePrice:listing.retail_price_mwk,quantity:item.qty}] : []
      })
      const [regularQuotes,marketQuotes] = await Promise.all([
        quoteLines(supabase,regularLines),
        quoteLines(supabase,marketLines,{tiers:[]})
      ])
      bagItems = (cart || []).flatMap<BagItem>(item => {
        const listing = retailListings?.find(row => row.listing_id === item.market_listing_id && row.product_id === item.product_id)
        if (item.market_listing_id) return listing ? [{
          id:item.id,product_id:item.product_id,listing_id:item.market_listing_id,variant_id:null,title:listing.title,
          price_mwk:marketQuotes.get(item.id) ?? listing.retail_price_mwk,
          photo:photos?.find(photo => photo.product_id === item.product_id)?.url || null,qty:item.qty
        }] : []
        const product = products?.find(row => row.id === item.product_id)
        const variant = variants?.find(row => row.id === item.variant_id && row.product_id === item.product_id)
        return product ? [{id:item.id,product_id:item.product_id,variant_id:item.variant_id,variant_label:variant?.label || null,title:product.title,price_mwk:regularQuotes.get(item.id) ?? Number(variant?.price_mwk ?? product.price_mwk),photo:photos?.find(photo => photo.product_id === item.product_id)?.url || null,qty:item.qty}] : []
      })
    }
  }
  return <div className={'shell '+(full ? 'full' : '')}>
    <header className="top"><Link className="brand" href="/shop">DoorStep<span>·</span></Link>
      <form className="top-search" action={searchAction} role="search">
        <label className="sr-only" htmlFor="global-search">Search products and shops</label>
        <input id="global-search" type="search" name="q" placeholder={searchPlaceholder} defaultValue={searchValue}/>
        {searchCategory && <input type="hidden" name="category" value={searchCategory}/>}
        <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button>
      </form>
      <div className="row top-actions"><Bag initialItems={bagItems} authenticated={Boolean(user)} visible={!full}/></div>
    </header>
    <main className="content"><InstallAppBanner/>{children}</main>
    <footer className="company-footer">DoorStep Technologies · <Link href="/privacy">Privacy policy</Link></footer>
    {!full && <Navigation marketplace={marketplaceEnabled()}/>}
  </div>
}
