import Link from 'next/link'
import { Bag, type BagItem } from '@/components/Bag'
import type { StoreInfo } from '@/lib/storefront-types'
import type { User } from '@supabase/supabase-js'
import { LiveStoreStatus } from '@/components/LiveStoreStatus'

export function StorefrontHeader({ store, initialItems, authenticated, user, accountName, avatarUrl, accountInitials, searchValue, searchAction, searchPlaceholder, selectedCategory }: {
  store: StoreInfo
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
    {store.opening_hours && <div className="storefront-utility">
      <div className="storefront-utility-inner">
        <LiveStoreStatus openingHours={store.opening_hours_json} label={store.opening_hours}/>
      </div>
    </div>}
    <div className="storefront-main-header">
      <Link className="storefront-identity" href={'/shops/'+store.id} aria-label={store.name+' storefront'}>
        {store.logo_url
          ? <img className="storefront-logo" src={store.logo_url} alt=""/>
          : <span className="storefront-logo-placeholder" aria-hidden="true">{store.name.slice(0,1).toUpperCase()}</span>}
        <span className="storefront-identity-copy">
          <span className="storefront-name">{store.name}</span>
          {store.location && <small className="storefront-location">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s5-5.2 5-8A5 5 0 1 0 3 6c0 2.8 5 8 5 8Z"/><circle cx="8" cy="6" r="1.7"/></svg>
            {store.location}
          </small>}
        </span>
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
  </header>
}
