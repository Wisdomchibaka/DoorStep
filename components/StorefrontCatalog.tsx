import Link from 'next/link'
import { AddToBag } from '@/components/Bag'
import { StorefrontScrollControls } from '@/components/StorefrontScrollControls'
import { money } from '@/components/UI'
import type { Category, Product, StoreInfo } from '@/lib/storefront-types'
import { whatsappDigits } from '@/lib/whatsapp'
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

function ProductCard({ product, store, authenticated }: { product: Product; store: StoreInfo; authenticated: boolean }) {
  const whatsapp = whatsappDigits(store.whatsapp)
  const age = Date.now() - new Date(product.created_at).getTime()
  const isNew = age >= 0 && age <= 30 * 24 * 60 * 60 * 1000
  const stockLabel = product.stock < 1
    ? 'Out of Stock'
    : product.stock <= store.low_stock_threshold
      ? `Low Stock: ${product.stock} left`
      : 'In Stock'
  const whatsappText = [
    `Hello ${store.name}, I'm interested in ${product.title}.`,
    product.brand ? `Brand: ${product.brand}` : '',
    product.specs ? `Specs: ${product.specs}` : '',
    `Price: ${money(product.price_mwk)}${product.unit ? ' per '+product.unit : ''}`
  ].filter(Boolean).join('\n')
  const whatsappHref = whatsapp && 'https://wa.me/'+whatsapp+'?text='+encodeURIComponent(whatsappText)

  return <article className="store-product-card">
    <div className="store-product-media">
      {product.photo
        ? <img src={product.photo} alt={product.title} loading="lazy"/>
        : <div className="store-product-placeholder" aria-label={product.title}>▧</div>}
      {isNew && <span className="store-product-new">NEW</span>}
      <span className={'store-stock-badge '+(product.stock === 0 ? 'out' : product.stock <= store.low_stock_threshold ? 'low' : 'in')}>
        <span aria-hidden="true">●</span>{stockLabel}
      </span>
    </div>
    <div className="store-product-copy">
      <h3><Link href={'/products/'+product.id}>{product.title}</Link></h3>
      {product.brand && <small className="store-product-brand">{product.brand}</small>}
      <p className="store-product-specs">{product.specs}</p>
      <div className="store-product-price-line">
        <strong>{money(product.price_mwk)}</strong>
        {store.warranty_note && <small>{store.warranty_note}</small>}
      </div>
      <div className="store-product-location">
        <span aria-hidden="true">⌖</span>
        <span>{store.pickup_note ? store.pickup_note+' · '+store.location : store.location}</span>
      </div>
      <div className="store-product-actions">
        {whatsappHref
          ? <a className="store-product-whatsapp" href={whatsappHref} target="_blank" rel="noreferrer">Chat on WhatsApp</a>
          : <span className="store-product-whatsapp unavailable" aria-disabled="true">WhatsApp unavailable</span>}
        {product.variants.length
          ? <Link className="store-product-secondary" href={'/products/'+product.id}>View Details</Link>
          : <AddToBag compact product={{product_id:product.id,title:product.title,price_mwk:product.price_mwk,photo:product.photo}}
              authenticated={authenticated} returnTo={'/shops/'+store.id} maxQuantity={product.stock}/>}
      </div>
    </div>
  </article>
}

export function StorefrontCatalog({ store, categories, products, filteredProducts, filters, authenticated, error = false, filterErrorMessage = '' }: {
  store: StoreInfo
  categories: Category[]
  products: Product[]
  filteredProducts: Product[]
  filters: Filters
  authenticated: boolean
  error?: boolean
  filterErrorMessage?: string
}) {
  const brands = [...new Set(products.map(product => product.brand.trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b))
  const shopPath = '/shops/'+store.id
  const preserve = <>{filters.query && <input type="hidden" name="q" value={filters.query}/>}
    {filters.inStock && <input type="hidden" name="in_stock" value="1"/>}
    {filters.pickup && <input type="hidden" name="pickup" value="1"/>}
    {filters.minPrice && <input type="hidden" name="min_price" value={filters.minPrice}/>}
    {filters.maxPrice && <input type="hidden" name="max_price" value={filters.maxPrice}/>}</>

  return <>
    <RealtimeStockRefresh productIds={products.map(product => product.id)} />
    {store.tagline && <div className="storefront-promo"><strong>{store.tagline}</strong>
      {store.warranty_note && <span> · {store.warranty_note}</span>}</div>}
    <section className="store-arrivals" aria-labelledby="new-arrivals-title">
      <div className="store-section-heading">
        <div><h1 id="new-arrivals-title">New arrivals</h1>
          <p>Latest products from {store.name} · current prices and stock from the shop.</p></div>
        <div className="store-arrivals-actions">
          <a href="#browse-all">View all ({products.length}) →</a>
          <StorefrontScrollControls targetId="store-arrivals-track"/>
        </div>
      </div>
      {error ? <div role="alert" className="card empty">Could not load products. Please try again.</div> :
        products.length ? <div className="store-arrivals-track" id="store-arrivals-track">
          {products.slice(0,6).map(product => <ProductCard key={product.id} product={product} store={store} authenticated={authenticated}/>)}
        </div> : <div className="card empty">No products have been published by this shop yet.</div>}
    </section>

    <section className="store-catalog" id="browse-all" aria-labelledby="browse-all-title">
      <aside className="store-sidebar">
        <form action={shopPath} method="get" className="store-filter-card">
          {filters.query && <input type="hidden" name="q" value={filters.query}/>}
          {filters.category && <input type="hidden" name="category" value={filters.category}/>}
          {filters.brand && <input type="hidden" name="brand" value={filters.brand}/>}
          {filters.sort && <input type="hidden" name="sort" value={filters.sort}/>}
          <h2>Browse Categories</h2>
          <ul className="store-category-tree">
            {categories.map(category => <li key={category.id}>
              <Link className={filters.category === category.name ? 'selected' : ''} href={shopPath+'?category='+encodeURIComponent(category.name)}>
                <span aria-hidden="true">›</span>{category.name}</Link>
            </li>)}
          </ul>
          <fieldset>
            <legend>Availability</legend>
            <label><input type="checkbox" name="in_stock" value="1" defaultChecked={filters.inStock}/> In Stock</label>
            <label><input type="checkbox" name="pickup" value="1" defaultChecked={filters.pickup} disabled={!store.pickup_note}/> Store Pickup</label>
          </fieldset>
          <fieldset>
            <legend>Price Range (MWK)</legend>
            <div className="store-price-inputs">
              <label><span className="sr-only">Minimum price</span><input name="min_price" type="number" min="0" step="1" placeholder="Min" defaultValue={filters.minPrice}/></label>
              <span>–</span>
              <label><span className="sr-only">Maximum price</span><input name="max_price" type="number" min="0" step="1" placeholder="Max" defaultValue={filters.maxPrice}/></label>
            </div>
          </fieldset>
          <button className="store-filter-submit" type="submit">Apply filters</button>
        </form>
        {store.whatsapp && <a className="store-help-card" href={'https://wa.me/'+whatsappDigits(store.whatsapp)+'?text='+encodeURIComponent('Hello '+store.name+', I need help choosing a product.')} target="_blank" rel="noreferrer">
          <span className="store-help-icon" aria-hidden="true">◉</span><span><strong>Need Help?</strong><small>Chat on WhatsApp</small><small>{store.whatsapp}</small></span>
        </a>}
      </aside>

      <div className="store-catalog-main">
        <div className="store-catalog-heading">
          <div><h2 id="browse-all-title">Browse All Products</h2>
            <span className="muted">{filteredProducts.length} of {products.length} products</span></div>
          <form action={shopPath} method="get" className="store-sort-form">
            {preserve}
            <label><span className="sr-only">Filter by category</span>
              <select name="category" defaultValue={filters.category}><option value="">All categories</option>
                {categories.map(category => <option value={category.name} key={category.id}>{category.name}</option>)}</select></label>
            <label><span className="sr-only">Filter by brand</span>
              <select name="brand" defaultValue={filters.brand}><option value="">All brands</option>
                {brands.map(brand => <option value={brand} key={brand}>{brand}</option>)}</select></label>
            <label><span className="sr-only">Sort products</span>
              <select name="sort" defaultValue={filters.sort}><option value="newest">Sort: Newest</option>
                <option value="price_asc">Price: Low to High</option><option value="price_desc">Price: High to Low</option>
                <option value="name_asc">Name: A to Z</option></select></label>
            <button type="submit">Apply</button>
          </form>
        </div>
        {categories.length > 0 && <nav className="store-quick-filters" aria-label="Quick product filters">
          <Link className={!filters.category ? 'selected' : ''} href={shopPath+'#browse-all'}>All products</Link>
          {categories.map(category => <Link className={filters.category === category.name ? 'selected' : ''} key={category.id}
            href={shopPath+'?category='+encodeURIComponent(category.name)+'#browse-all'}>{category.name}</Link>)}
        </nav>}
        {filterErrorMessage && <p role="alert" className="notice">{filterErrorMessage}</p>}
        {error ? <div role="alert" className="card empty">Could not load products. Please try again.</div> :
          filteredProducts.length ? <div className="store-product-grid">
            {filteredProducts.map(product => <ProductCard key={product.id} product={product} store={store} authenticated={authenticated}/>)}
          </div> : <div className="card empty">No products match these filters.</div>}
      </div>
    </section>
  </>
}
