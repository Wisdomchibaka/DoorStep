import Link from 'next/link'
import { Navigation } from './Navigation'
import { Bag, type BagItem } from './Bag'
import { InstallAppBanner } from './InstallAppBanner'
import { createClient } from '@/lib/supabase/server'
import { quoteLines } from '@/lib/pricing'
import type { User } from '@supabase/supabase-js'
import { StorefrontHeader } from '@/components/StorefrontHeader'
import type { Category, StoreInfo } from '@/lib/storefront-types'

export async function Frame({ children, full = false, searchValue = '', searchAction = '/search', searchPlaceholder = 'Search products and shops', searchCategory = '', initialUser, storefront, storeCategories = [], selectedCategory = '' }: {
  children: React.ReactNode
  full?: boolean
  searchValue?: string
  searchAction?: string
  searchPlaceholder?: string
  searchCategory?: string
  initialUser?: User | null
  storefront?: StoreInfo
  storeCategories?: Category[]
  selectedCategory?: string
}) {
  const supabase = await createClient()
  const user = initialUser === undefined ? (await supabase.auth.getUser()).data.user : initialUser
  const accountProfileQuery = user
    ? await supabase.from('profiles').select('full_name,avatar_url').eq('id',user.id).maybeSingle()
    : null
  if (accountProfileQuery?.error) throw accountProfileQuery.error
  const accountProfile = accountProfileQuery?.data ?? null
  const accountName = user
    ? String(accountProfile?.full_name && accountProfile.full_name !== 'Doorstep member'
      ? accountProfile.full_name
      : user.user_metadata.full_name || user.user_metadata.name || user.email?.split('@')[0] || 'Me')
    : ''
  const nameParts = accountName.trim().split(/\s+/).filter(Boolean)
  const accountInitials = nameParts.length > 1
    ? (nameParts[0][0] + nameParts[nameParts.length-1][0]).toUpperCase()
    : (nameParts[0] || 'Me').slice(0,2).toUpperCase()
  const avatarUrl = user
    ? accountProfile?.avatar_url || String(user.user_metadata.avatar_url || user.user_metadata.picture || '')
    : ''
  let bagItems: BagItem[] = []
  if (user && !full) {
    const { data: cart } = await supabase.from('cart_items').select('id,product_id,variant_id,qty').eq('user_id',user.id)
    const productIds = [...new Set((cart || []).map(item => item.product_id))]
    if (cart?.length) {
      const [{ data: products },{ data: photos },{ data: variants }] = await Promise.all([
        supabase.from('product_storefront').select('id,title,price_mwk,shop_id').in('id',productIds),
        supabase.from('product_photos').select('product_id,url').in('product_id',productIds).order('sort_order'),
        supabase.from('product_options').select('id,product_id,label,price_mwk').in('product_id',productIds)
      ])
      const lines = (cart || []).flatMap(item => {
        const product = products?.find(row => row.id === item.product_id)
        const variant = variants?.find(row => row.id === item.variant_id && row.product_id === item.product_id)
        return product ? [{id:item.id,productId:product.id,shopId:product.shop_id,basePrice:variant?.price_mwk ?? product.price_mwk,quantity:item.qty}] : []
      })
      const quotes = await quoteLines(supabase,lines)
      bagItems = (cart || []).flatMap<BagItem>(item => {
        const product = products?.find(row => row.id === item.product_id)
        const variant = variants?.find(row => row.id === item.variant_id && row.product_id === item.product_id)
        return product ? [{id:item.id,product_id:item.product_id,variant_id:item.variant_id,variant_label:variant?.label || null,title:product.title,price_mwk:quotes.get(item.id) ?? Number(variant?.price_mwk ?? product.price_mwk),photo:photos?.find(photo => photo.product_id === item.product_id)?.url || null,qty:item.qty}] : []
      })
    }
  }
  return <div className={'shell '+(full ? 'full ' : '')+(storefront ? 'storefront-shell' : '')}>
    {storefront
      ? <StorefrontHeader store={storefront} categories={storeCategories} initialItems={bagItems} authenticated={Boolean(user)} user={user}
          accountName={accountName} avatarUrl={avatarUrl} accountInitials={accountInitials} searchValue={searchValue}
          searchAction={searchAction} searchPlaceholder={searchPlaceholder} selectedCategory={selectedCategory}/>
      : <header className="top"><Link className="brand" href="/shop">DoorStep<span>·</span></Link>
          <form className="top-search" action={searchAction} role="search">
            <label className="sr-only" htmlFor="global-search">Search products and shops</label>
            <input id="global-search" type="search" name="q" placeholder={searchPlaceholder} defaultValue={searchValue}/>
            {searchCategory && <input type="hidden" name="category" value={searchCategory}/>}
            <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button>
          </form>
          <div className="row top-actions">
            <Bag initialItems={bagItems} authenticated={Boolean(user)} visible={!full}/>
            <Link className="account-link" href={user ? '/me' : '/auth'} aria-label={user ? `My account, ${accountName}` : 'Sign in'}>
              {user && (avatarUrl
                ? <img className="account-avatar" src={avatarUrl} alt=""/>
                : <span className="account-avatar" aria-hidden="true">{accountInitials}</span>)}
              <span className="account-name">{user ? accountName : 'Sign in'}</span>
            </Link>
          </div>
        </header>}
    <main className={'content '+(storefront ? 'storefront-content' : '')}><InstallAppBanner/>{children}</main>
    {!storefront && <footer className="company-footer">DoorStep Technologies · <Link href="/privacy">Privacy policy</Link></footer>}
    {!full && !storefront && <Navigation/>}
  </div>
}
