import Link from 'next/link'
import { Bag, type BagItem } from '@/components/Bag'
import type { Category, StoreInfo } from '@/lib/storefront-types'
import type { User } from '@supabase/supabase-js'
import { LiveStoreStatus } from '@/components/LiveStoreStatus'

export function StorefrontHeader({ store, categories, initialItems, authenticated, user, accountName, avatarUrl, accountInitials, searchValue, searchAction, searchPlaceholder, selectedCategory }: {
  store: StoreInfo
  categories: Category[]
  initialItems: BagItem[]
  authenticated: boolean
  user: User | null
  accountName: string
  avatarUrl: string
  accountInitials: string
  searchValue: string
  searchAction: string
  searchPlaceholder: string
  selectedCategory: string
}) {
  return <header className="storefront-header">
    <div className="storefront-utility">
      <div className="storefront-utility-inner">
        {store.location && <span>{store.location}</span>}
        {store.opening_hours && <LiveStoreStatus openingHours={store.opening_hours_json} label={store.opening_hours}/>}
      </div>
    </div>
    <div className="storefront-main-header">
      <Link className="storefront-identity" href={'/shops/'+store.id} aria-label={store.name+' storefront'}>
        {store.logo_url
          ? <img className="storefront-logo" src={store.logo_url} alt=""/>
          : <span className="storefront-name">{store.name}</span>}
      </Link>
      <form className="storefront-search" action={searchAction} role="search">
        <label className="sr-only" htmlFor="storefront-search">Search {store.name}</label>
        <input id="storefront-search" type="search" name="q" placeholder={searchPlaceholder} defaultValue={searchValue}/>
        {selectedCategory && <input type="hidden" name="category" value={selectedCategory}/>}
        <button type="submit" aria-label="Search products">⌕</button>
      </form>
      <div className="storefront-actions">
        <Bag initialItems={initialItems} authenticated={authenticated}/>
        <Link className={'account-link storefront-account '+(!user ? 'storefront-sign-in' : '')} href={user ? '/me' : '/auth'} aria-label={user ? `My account, ${accountName}` : 'Sign in'}>
          {user && (avatarUrl
            ? <img className="account-avatar" src={avatarUrl} alt=""/>
            : <span className="account-avatar" aria-hidden="true">{accountInitials}</span>)}
          <span className="account-name">{user ? accountName : 'Sign in'}</span>
        </Link>
      </div>
    </div>
    <nav className="storefront-category-nav" aria-label={store.name+' categories'}>
      <Link className={!selectedCategory ? 'selected' : ''} href={'/shops/'+store.id}>All products</Link>
      {categories.map(category => <Link className={selectedCategory === category.name ? 'selected' : ''} key={category.id}
        href={'/shops/'+store.id+'?category='+encodeURIComponent(category.name)}>{category.name}</Link>)}
    </nav>
  </header>
}
