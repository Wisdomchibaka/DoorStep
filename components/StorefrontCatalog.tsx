'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AddToBag } from '@/components/Bag'
import { money } from '@/components/UI'
import { Share } from '@/components/Share'
import type { Category, Product, StoreInfo } from '@/lib/storefront-types'
import { displayCategoryName, visibleProductCategories } from '@/lib/storefront-display'
import { RealtimeStockRefresh } from '@/components/RealtimeStockRefresh'

type Filters = {
  query: string
  category: string
  brand: string
  inStock: boolean
  pickup: boolean
  minPrice: string
  maxPrice: string
  sort: string
}

function ProductCard({ product, categories, store, authenticated, isOwner }: {
  product: Product
  categories: Category[]
  store: StoreInfo
  authenticated: boolean
  isOwner: boolean
}) {
  const age = Date.now() - new Date(product.created_at).getTime()
  const isNew = age >= 0 && age <= 30 * 24 * 60 * 60 * 1000
  const category = categories.find(item => item.id === product.category_id)
  const stockLabel = product.stock < 1
    ? 'Out of stock'
    : product.stock <= store.low_stock_threshold
      ? `Only ${product.stock} left`
      : 'In stock'
  return <article className="store-product-card">
    <Link className="store-product-media" href={'/products/'+product.id} aria-label={'View '+product.title}>
      {product.photo
        ? <img src={product.photo} alt={product.title} loading="lazy"/>
        : <span className="store-product-placeholder" aria-hidden="true">▧</span>}
      {isNew && <span className="store-product-new">NEW</span>}
      <span className={'store-stock-badge '+(product.stock === 0 ? 'out' : product.stock <= store.low_stock_threshold ? 'low' : 'in')}>
        <span aria-hidden="true">●</span>{stockLabel}
      </span>
    </Link>
    <div className="store-product-copy">
      <div className="store-product-rating" aria-label={product.review_count
        ? `${product.average_rating?.toFixed(1)} out of 5 from ${product.review_count} reviews`
        : 'No reviews yet'}>
        {product.review_count
          ? <><span aria-hidden="true">★</span> {product.average_rating?.toFixed(1)} <small>({product.review_count} {product.review_count === 1 ? 'review' : 'reviews'})</small></>
          : <small>No reviews yet</small>}
      </div>
      {category && <small className="store-product-category">{displayCategoryName(category.name)}</small>}
      <h3><Link href={'/products/'+product.id}>{product.title}</Link></h3>
      {product.brand && <small className="store-product-brand">{product.brand}</small>}
      <div className="store-product-price-line">
        <strong>{product.variants.length ? 'From '+money(product.price_mwk) : money(product.price_mwk)}</strong>
        {product.base_price_mwk > product.price_mwk && <del>{money(product.base_price_mwk)}</del>}
        <small>per {product.unit || 'item'}</small>
      </div>
      <div className="store-product-actions">
        {isOwner
          ? <Share title={product.title+' · '+store.name}
              description={'See '+product.title+' from '+store.name+' on DoorStep.'}
              url={'/products/'+product.id} label="Share on WhatsApp"/>
          : product.variants.length
          ? <Link className="store-product-secondary" href={'/products/'+product.id}>Choose options</Link>
          : <AddToBag compact product={{product_id:product.id,title:product.title,price_mwk:product.price_mwk,photo:product.photo}}
              authenticated={authenticated} returnTo={'/shops/'+store.id} maxQuantity={product.stock}/>}
      </div>
    </div>
  </article>
}

export function StorefrontCatalog({ store, categories, products, filters, brandOptions, productCount, totalCount, page, pageSize, authenticated, isOwner, error = false, filterErrorMessage = '' }: {
  store: StoreInfo
  categories: Category[]
  products: Product[]
  filters: Filters
  brandOptions: string[]
  productCount: number
  totalCount: number
  page: number
  pageSize: number
  authenticated: boolean
  isOwner: boolean
  error?: boolean
  filterErrorMessage?: string
}) {
  const [view, setView] = useState<'grid'|'list'>('grid')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedBrand, setSelectedBrand] = useState(filters.brand)
  const shopPath = '/shops/'+store.id
  const pageCount = Math.ceil(totalCount/pageSize)
  const productCategories = visibleProductCategories(categories,brandOptions)
  const hasActiveFilters = Boolean(filters.query.trim() || filters.category || filters.brand
    || filters.inStock || filters.pickup || filters.minPrice || filters.maxPrice)
  useEffect(() => setSelectedBrand(filters.brand), [
    filters.brand,filters.category,filters.query,filters.inStock,filters.pickup,
    filters.minPrice,filters.maxPrice,filters.sort
  ])
  const preserve = <>{filters.query && <input type="hidden" name="q" value={filters.query}/>}
    {filters.category && <input type="hidden" name="category" value={filters.category}/>}
    {filters.brand && <input type="hidden" name="brand" value={filters.brand}/>}
    {filters.inStock && <input type="hidden" name="in_stock" value="1"/>}
    {filters.pickup && <input type="hidden" name="pickup" value="1"/>}
    {filters.minPrice && <input type="hidden" name="min_price" value={filters.minPrice}/>}
    {filters.maxPrice && <input type="hidden" name="max_price" value={filters.maxPrice}/>}</>
  function filterHref(category: string) {
    const params = new URLSearchParams()
    if (filters.query) params.set('q',filters.query)
    if (category) params.set('category',category)
    if (filters.brand) params.set('brand',filters.brand)
    if (filters.inStock) params.set('in_stock','1')
    if (filters.pickup) params.set('pickup','1')
    if (filters.minPrice) params.set('min_price',filters.minPrice)
    if (filters.maxPrice) params.set('max_price',filters.maxPrice)
    if (filters.sort) params.set('sort',filters.sort)
    const query = params.toString()
    return shopPath+(query ? '?'+query : '')+'#browse-all'
  }
  function pageHref(targetPage: number) {
    const params = new URLSearchParams()
    if (filters.query) params.set('q',filters.query)
    if (filters.category) params.set('category',filters.category)
    if (filters.brand) params.set('brand',filters.brand)
    if (filters.inStock) params.set('in_stock','1')
    if (filters.pickup) params.set('pickup','1')
    if (filters.minPrice) params.set('min_price',filters.minPrice)
    if (filters.maxPrice) params.set('max_price',filters.maxPrice)
    if (filters.sort) params.set('sort',filters.sort)
    if (targetPage > 1) params.set('page',String(targetPage))
    const query = params.toString()
    return shopPath+(query ? '?'+query : '')+'#browse-all'
  }

  return <>
    <RealtimeStockRefresh productIds={products.map(product => product.id)}/>
    <section className="store-catalog" id="browse-all" aria-labelledby="browse-all-title">
      <aside className="store-sidebar">
        <button className="store-mobile-filter-toggle" type="button" aria-expanded={filtersOpen}
          aria-controls="store-filter-panel" onClick={() => setFiltersOpen(open => !open)}>
          <span>Filters and categories</span><span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
        </button>
        <div className={'store-filter-panel '+(filtersOpen ? 'open' : '')} id="store-filter-panel">
          <h2>Product Categories</h2>
          <ul className="store-category-tree">
            <li><Link className={!filters.category ? 'selected' : ''} href={filterHref('')}>All products</Link></li>
            {productCategories.map(category => <li key={category.id}>
              <Link className={filters.category === category.name ? 'selected' : ''} href={filterHref(category.name)}>
                <span aria-hidden="true">›</span>{displayCategoryName(category.name)}</Link>
            </li>)}
          </ul>
          <form action={shopPath} method="get" className="store-filter-card">
            {filters.query && <input type="hidden" name="q" value={filters.query}/>}
            {filters.category && <input type="hidden" name="category" value={filters.category}/>}
            {filters.sort && <input type="hidden" name="sort" value={filters.sort}/>}
            {selectedBrand && <input type="hidden" name="brand" value={selectedBrand}/>}
            {brandOptions.length > 0 && <fieldset>
              <legend>Brands</legend>
              {brandOptions.map(brand => <label key={brand}>
                <input type="checkbox" checked={selectedBrand === brand}
                  onChange={event => setSelectedBrand(event.currentTarget.checked ? brand : '')}/>
                {brand}
              </label>)}
            </fieldset>}
            <fieldset>
              <legend>Availability</legend>
              <label><input type="checkbox" name="in_stock" value="1" defaultChecked={filters.inStock}/> In stock</label>
              <label><input type="checkbox" name="pickup" value="1" defaultChecked={filters.pickup} disabled={!store.pickup_note}/> Store pickup</label>
            </fieldset>
            <fieldset>
              <legend>Price range (MWK)</legend>
              <div className="store-price-inputs">
                <label><span className="sr-only">Minimum price (MWK)</span><input name="min_price" type="number" min="0" max="1000000000" step="1" placeholder="Min" defaultValue={filters.minPrice}/></label>
                <span>–</span>
                <label><span className="sr-only">Maximum price (MWK)</span><input name="max_price" type="number" min="0" max="1000000000" step="1" placeholder="Max" defaultValue={filters.maxPrice}/></label>
              </div>
            </fieldset>
            <button className="store-filter-submit" type="submit">Apply filters</button>
          </form>
        </div>
      </aside>

      <div className="store-catalog-main">
        <div className="store-catalog-heading">
          <div><h1 id="browse-all-title">Shop products</h1>
            <span className="muted">{totalCount
              ? `Showing ${(page-1)*pageSize+1}–${Math.min(page*pageSize,totalCount)} of ${totalCount} products`
              : productCount === 0 ? 'No products added yet' : hasActiveFilters ? 'No matching products' : `${productCount} products in this shop`}</span></div>
          <div className="store-catalog-controls">
            <div className="store-view-toggle" role="group" aria-label="Product layout">
              <button type="button" aria-label="Grid view" aria-pressed={view==='grid'} onClick={() => setView('grid')}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="6" height="6" rx="1"/><rect x="12" y="2" width="6" height="6" rx="1"/><rect x="2" y="12" width="6" height="6" rx="1"/><rect x="12" y="12" width="6" height="6" rx="1"/></svg>
              </button>
              <button type="button" aria-label="List view" aria-pressed={view==='list'} onClick={() => setView('list')}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="16" height="5" rx="1"/><rect x="2" y="12" width="16" height="5" rx="1"/></svg>
              </button>
            </div>
            <form action={shopPath} method="get" className="store-sort-form">
              {preserve}
              <label><span className="sr-only">Sort products</span>
                <select name="sort" defaultValue={filters.sort}
                  onChange={event => event.currentTarget.form?.requestSubmit()}>
                  <option value="newest">Newest first</option>
                  <option value="price_asc">Price: Low to High</option><option value="price_desc">Price: High to Low</option>
                  <option value="name_asc">Name: A to Z</option></select></label>
            </form>
          </div>
        </div>
        {filterErrorMessage && <p role="alert" className="notice">{filterErrorMessage}</p>}
        {error ? <div role="alert" className="card empty">Could not load products. Please try again.</div> :
          products.length ? <div className={'store-product-grid '+(view==='list' ? 'list-view' : '')}>
            {products.map(product => <ProductCard key={product.id} product={product} categories={productCategories} store={store}
              authenticated={authenticated} isOwner={isOwner}/>)}
          </div> : productCount === 0
            ? <div className="card empty store-empty-state store-empty-onboarding">
                <span className="store-empty-icon" aria-hidden="true">✦</span>
                <div><strong>This shop is getting ready.</strong><p>Products will appear here as soon as the shop owner adds them. Check back soon.</p></div>
                {isOwner && <Link className="primary" href={'/create?type=product&shop='+store.id}>Add your first product</Link>}
              </div>
            : hasActiveFilters
              ? <div className="card empty store-empty-state"><p>No products match your filters.</p>
                  <Link className="secondary" href={shopPath+'#browse-all'}>Clear filters</Link></div>
              : <div className="card empty store-empty-state"><p>No products on this page.</p>
                  {page > 1 && <Link className="secondary" href={pageHref(1)}>Return to page 1</Link>}</div>}
        {pageCount > 1 && <nav className="store-pagination" aria-label="Product pages">
          {page > 1 ? <Link href={pageHref(page-1)}>Previous</Link> : <span aria-disabled="true">Previous</span>}
          <span>Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={pageHref(page+1)}>Next</Link> : <span aria-disabled="true">Next</span>}
        </nav>}
      </div>
    </section>
  </>
}
