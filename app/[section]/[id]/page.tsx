import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Action, Badge, Empty, Heading, money, Photo } from '@/components/UI'
import { Share } from '@/components/Share'
import { catalog, currentUser, listings } from '@/lib/data'
import { OrderDetail } from '@/components/OrderDetail'
import { JobDetail } from '@/components/JobDetail'
import { AddToBag } from '@/components/Bag'
import { ProductGallery } from '@/components/ProductGallery'
import { perform } from '@/app/actions'
import { createClient } from '@/lib/supabase/server'
import { displayShopName, displayShopText } from '@/lib/brand'
import { StorefrontCatalog } from '@/components/StorefrontCatalog'
import { ShopProductManager } from '@/components/ShopProductManager'
import { ShopEngagement } from '@/components/ShopEngagement'
import type { StoreInfo } from '@/lib/storefront-types'
import { displayCategoryName, shopBrandOptions } from '@/lib/storefront-display'

export async function generateMetadata({ params }: { params: Promise<{ section: string; id: string }> }): Promise<Metadata> {
  const { section, id } = await params
  if (['jobs','vehicles','requests'].includes(section)) notFound()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return {}
  const db = await createClient()

  if (section === 'products') {
    const { data: product } = await db.from('product_storefront').select('id,shop_id,title,description').eq('id',id).eq('status','active').maybeSingle()
    if (!product) return {}
    const [{ data: shop },{ data: photo }] = await Promise.all([
      db.from('shop_storefront').select('name').eq('id',product.shop_id).maybeSingle(),
      db.from('product_photos').select('url').eq('product_id',id).order('sort_order').limit(1).maybeSingle()
    ])
    const title = product.title+' · '+(shop?.name ? displayShopName(shop.name) : 'DoorStep')
    const description = String(product.description || '').trim().slice(0, 180) || 'View this product and shop on DoorStep.'
    return { title, description, openGraph: { title, description, url:'/products/'+id, siteName:'DoorStep', type:'website', images:photo?.url ? [{url:photo.url}] : undefined } }
  }

  if (section === 'shops') {
    const { data: shop } = await db.from('shop_storefront').select('name,tagline,story,cover_url').eq('id',id).maybeSingle()
    if (!shop) return {}
    const title = displayShopName(shop.name)+' · DoorStep'
    const description = displayShopText(shop.name,String(shop.tagline || shop.story || 'Visit this shop on DoorStep.')).trim().slice(0, 180)
    return { title, description, openGraph: { title, description, url:'/shops/'+id, siteName:'DoorStep', type:'website', images:shop.cover_url ? [{url:shop.cover_url}] : undefined } }
  }

  return {}
}

export default async function Detail({ params, searchParams }: {
  params: Promise<{ section: string, id: string }>, searchParams: Promise<{
    error?: string
    q?: string
    category?: string
    brand?: string
    in_stock?: string
    pickup?: string
    min_price?: string
    max_price?: string
    sort?: string
    page?: string
  }>
}) {
  const { section, id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()
  const { db, user } = await currentUser()
  const query = await searchParams
  const error = query.error
  let searchAction = '/search'
  let searchPlaceholder = 'Search products and shops'
  let searchValue = ''
  let searchCategory = ''
  let content: React.ReactNode
  let frameStorefront: StoreInfo | undefined
  let frameSelectedCategory = ''
  if (section === 'orders') return <OrderDetail id={id} error={error}/>
  if (section === 'jobs') return <JobDetail id={id} error={error}/>
  if (section === 'products') {
    const { data: p } = await db.from('product_storefront').select('*').eq('id',id).eq('status','active').maybeSingle()
    if (!p) notFound()
    const [{ data: photos },{ data: shop },{ data: price },{ data: reviews },{ data: variants },{ data: privateShop,error: privateShopError }] = await Promise.all([
      db.from('product_photos').select('url').eq('product_id',id).order('sort_order'),
      db.from('shop_storefront').select('name').eq('id',p.shop_id).maybeSingle(),
      db.from('product_catalog_prices').select('price_mwk').eq('product_id',id).is('variant_id',null).maybeSingle(),
      db.from('product_reviews_public').select('id,rating,comment').eq('product_id',id),
      db.from('product_options').select('id,label,price_mwk,stock').eq('product_id',id).order('created_at'),
      user ? db.from('shop_owner_details').select('owner_id').eq('id',p.shop_id).maybeSingle() : Promise.resolve({data:null,error:null})
    ])
    if (privateShopError) throw privateShopError
    const isOwner = Boolean(privateShop?.owner_id && privateShop.owner_id === user?.id)
    const startingPrice = variants?.length ? Math.min(...variants.map(variant => Number(variant.price_mwk))) : Number(price?.price_mwk ?? p.price_mwk)
    const availableStock = variants?.length ? variants.reduce((sum,variant) => sum + Number(variant.stock || 0),0) : Number(p.stock || 0)
    content = <>
      <div className="crumb product-breadcrumb"><Link href="/shop">Shop</Link><span aria-hidden="true">/</span>{p.title}</div>
      <div className="product-detail-layout">
        <div className="product-detail-media"><ProductGallery photos={photos || []} title={p.title}/></div>
        <div className="product-detail-info">
          <p className="product-detail-eyebrow">{shop?.name ? displayShopName(shop.name) : 'DoorStep marketplace'}</p>
          <Heading title={p.title}/>{error && <p className="notice">{error}</p>}
          <p className="product-detail-price">{variants?.length ? 'From '+money(startingPrice) : money(price?.price_mwk ?? p.price_mwk)} <small>/ {p.unit || 'item'}</small></p>
          <p className={'product-detail-stock '+(availableStock > 0 ? 'available' : 'unavailable')}>
            <span aria-hidden="true">●</span>{availableStock > 0 ? (availableStock <= 5 ? 'Limited stock · '+availableStock+' available' : 'In stock') : 'Currently out of stock'}
          </p>
          <Link className="product-detail-shop-link" href={'/shops/'+p.shop_id}>Visit {shop?.name ? displayShopName(shop.name) : 'shop'} <span aria-hidden="true">→</span></Link>
          {p.description && <div className="product-detail-description"><h2>Product details</h2><p>{p.description}</p></div>}
          <section className="product-purchase" aria-label="Purchase options">
            {isOwner
              ? <div className="product-owner-actions">
                  <Share title={p.title+' · '+(shop?.name ? displayShopName(shop.name) : 'DoorStep')}
                    description={'See '+p.title+' from '+(shop?.name ? displayShopName(shop.name) : 'this shop')+' on DoorStep.'}
                    url={'/products/'+id} label="Share on WhatsApp"/>
                  <Link className="secondary" href={'/shops/'+p.shop_id+'#products'}>Manage product</Link>
                </div>
              : <AddToBag product={{product_id:id,title:p.title,price_mwk:startingPrice,photo:photos?.[0]?.url || null}} variants={variants?.map(variant => ({...variant,price_mwk:Number(variant.price_mwk)})) || []} authenticated={Boolean(user)} returnTo={'/products/'+id}/>}
            {!isOwner && <div className="product-secondary-actions">
                <Action action="save" id={id} secondary returnTo={'/products/'+id}>Save</Action>
                <Share title={p.title+' · '+(shop?.name ? displayShopName(shop.name) : 'DoorStep')}
                  description={'See '+p.title+' from '+(shop?.name ? displayShopName(shop.name) : 'this shop')+' on DoorStep.'}
                  url={'/products/'+id}/>
            </div>}
          </section>
        </div>
      </div>
      <section className="product-detail-reviews"><h2>Customer reviews</h2>{reviews?.length ? reviews.map((r,i) => <div className="card" key={i}>★ {r.rating} · {r.comment}</div>) : <Empty>No reviews yet. Be the first to share your experience after ordering.</Empty>}</section>
    </>
  } else if (section === 'shops') {
    const [{ data: privateShop },{ data: publicShop },{ data: shopCategories },brandFacetResult] = await Promise.all([
      user ? db.from('shop_owner_details').select('*').eq('id',id).maybeSingle() : Promise.resolve({data:null}),
      db.from('shop_storefront').select('*').eq('id',id).maybeSingle(),
      db.from('category_storefront').select('id,name,sort_order').eq('shop_id',id).order('sort_order'),
      db.from('product_storefront').select('brand',{count:'exact'}).eq('shop_id',id).eq('status','active').limit(1000)
    ])
    if (brandFacetResult.error) throw brandFacetResult.error
    const productCount = brandFacetResult.count ?? (brandFacetResult.data || []).length
    const brandOptions = shopBrandOptions((brandFacetResult.data || []).map(row => String(row.brand || '')),shopCategories || [])
    const shop = privateShop || publicShop
    if (!shop) notFound()
    const selectedCategory = shopCategories?.find(category => category.name === query.category)
    searchAction = '/shops/'+id
    searchPlaceholder = 'Search this shop'
    searchValue = query.q || ''
    searchCategory = selectedCategory?.name || ''
    const owner = Boolean(privateShop && user?.id === privateShop.owner_id)
    const [reviewSummaryResult,shopReviewsResult,ownReviewResult,followResult,orderResult] = await Promise.all([
      db.from('shop_review_summary').select('average_rating,review_count').eq('shop_id',id).maybeSingle(),
      db.from('shop_reviews_public').select('id,rating,comment,created_at').eq('shop_id',id).order('created_at',{ascending:false}).limit(8),
      user && !owner
        ? db.from('shop_reviews').select('rating,comment').eq('shop_id',id).eq('buyer_id',user.id).maybeSingle()
        : Promise.resolve({data:null,error:null}),
      user && !owner
        ? db.from('follows').select('shop_id').eq('user_id',user.id).eq('shop_id',id).maybeSingle()
        : Promise.resolve({data:null,error:null}),
      user && !owner
        ? db.from('orders').select('id').eq('buyer_id',user.id).eq('shop_id',id).eq('status','received').limit(1).maybeSingle()
        : Promise.resolve({data:null,error:null})
    ])
    const engagementError = reviewSummaryResult.error || shopReviewsResult.error
      || ownReviewResult.error || followResult.error || orderResult.error
    if (engagementError) throw engagementError
    const reviewSummary = reviewSummaryResult.data
    const shopReviews = shopReviewsResult.data
    const ownReview = ownReviewResult.data
    const followedShop = followResult.data
    const receivedOrder = orderResult.data
    const store: StoreInfo = {
      id,
      name:displayShopName(shop.name),
      slug:shop.slug,
      tagline:displayShopText(shop.name,String(shop.tagline || '')),
      logo_url:shop.logo_url,
      location:String(shop.location || ''),
      opening_hours:String(shop.opening_hours || ''),
      opening_hours_json:String(shop.opening_hours_json || ''),
      low_stock_threshold:Number(shop.low_stock_threshold || 5),
      warranty_note:String(shop.warranty_note || ''),
      pickup_note:String(shop.pickup_note || '')
    }
    frameStorefront = store
    const minPrice = query.min_price ? Number(query.min_price) : undefined
    const maxPrice = query.max_price ? Number(query.max_price) : undefined
    const invalidPriceRange = Boolean(
      query.min_price && (!Number.isSafeInteger(minPrice) || minPrice! < 0 || minPrice! > 1000000000)
      || query.max_price && (!Number.isSafeInteger(maxPrice) || maxPrice! < 0 || maxPrice! > 1000000000)
      || minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice
    )
    const invalidCategory = Boolean(query.category && !selectedCategory)
    const filterErrorMessage = invalidPriceRange
      ? 'Enter a valid minimum and maximum price range.'
      : invalidCategory ? 'That category is not available in this shop.' : ''
    const sort = ['newest','price_asc','price_desc','name_asc'].includes(query.sort || '') ? query.sort! : 'newest'
    const selectedBrand = query.brand?.trim() || ''
    const parsedPage = Number(query.page || 1)
    const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage,4167) : 1
    const catalogResult = filterErrorMessage
      ? {error:false,products:[],totalCount:0,pageSize:24}
      : await catalog({
          shopId:id,query:query.q,categoryId:selectedCategory?.id,brand:selectedBrand,
          inStock:query.in_stock==='1',pickup:query.pickup==='1',minPrice,maxPrice,sort,page
        })
    const products = catalogResult.error ? [] : catalogResult.products
    const storeCategories = (shopCategories || []).map(category => ({id:category.id,name:category.name,sort_order:category.sort_order}))
    frameSelectedCategory = selectedCategory?.name || ''
    const filters = {
      query:query.q || '',
      category:selectedCategory?.name || '',
      brand:selectedBrand,
      inStock:query.in_stock === '1',
      pickup:query.pickup === '1',
      minPrice:query.min_price || '',
      maxPrice:query.max_price || '',
      sort
    }
    const { data: shopOrders } = owner ? await db.from('orders').select('id,status,total_mwk,created_at').eq('shop_id',id).order('created_at',{ascending:false}).limit(10) : {data:[]}
    const { data: managedProducts } = owner ? await db.from('shop_owner_product_management').select('*').eq('shop_id',id).order('created_at',{ascending:false}) : {data:[]}
    const productIds = (managedProducts || []).map(product => product.id)
    const { data: managedVariants } = owner && productIds.length
      ? await db.from('shop_owner_variant_management').select('*').in('product_id',productIds).order('label')
      : {data:[]}
    content = <>
      {error && <p className="notice">{error}</p>}
      {owner && privateShop?.approval_status === 'pending' && <p className="notice">Your shop is private until an administrator approves it.</p>}
      {owner && privateShop?.approval_status === 'rejected' && <p className="notice">Update your shop details and submit again for administrator review.</p>}
      {owner && <div className="row wrap shop-owner-actions">
        <Link className="primary" href={'/create?type=product&shop='+id}>Add a product</Link>
        <Link className="secondary" href={'/create?type=shop&shop='+id}>Edit shop</Link>
      </div>}
      <section className="storefront-brand-hero" aria-label={store.name+' shop information'}>
        <div className="storefront-brand-cover">
          {shop.cover_url && <img src={shop.cover_url} alt="" />}
          <span aria-hidden="true"/>
        </div>
        <div className="storefront-brand-profile">
          <div className="storefront-brand-avatar">
            {shop.logo_url ? <img src={shop.logo_url} alt={store.name+' logo'}/> : <span>{store.name.slice(0,2).toUpperCase()}</span>}
          </div>
          <div className="storefront-brand-copy">
            <h1>{store.name}</h1>
            {store.location && <p>{store.location}</p>}
            {store.tagline && <p className="storefront-brand-tagline">{store.tagline}</p>}
          </div>
          <div className="storefront-brand-actions">
            <Share title={store.name+' · DoorStep'}
              description={store.tagline || 'Visit this shop on DoorStep.'}
              url={'/shops/'+id} label="Share shop"/>
          </div>
        </div>
        {shop.story && <p className="storefront-brand-story">{displayShopText(shop.name,String(shop.story))}</p>}
      </section>
      <ShopEngagement shopId={id}
        averageRating={reviewSummary?.average_rating == null ? null : Number(reviewSummary.average_rating)}
        reviewCount={Number(reviewSummary?.review_count || 0)} reviews={shopReviews || []}
        ownReview={ownReview || null} isOwner={owner} authenticated={Boolean(user)}
        isFollowing={Boolean(followedShop)} canReview={Boolean(receivedOrder)}/>
      <StorefrontCatalog store={store} categories={storeCategories} products={products}
        filters={filters} brandOptions={brandOptions} productCount={productCount}
        totalCount={catalogResult.totalCount} page={page} pageSize={catalogResult.pageSize}
        authenticated={Boolean(user)} isOwner={owner} error={catalogResult.error} filterErrorMessage={filterErrorMessage}/>
      {owner && <section className="seller-dashboard">
        <h2>Seller dashboard</h2><nav className="segments wrap"><a href="#products">Products</a><a href="#categories">Categories</a><a href="#orders">Orders</a><a href="#messages">Messages</a><a href="#settings">Settings</a></nav>
        <div id="products" className="card seller-products">
          <div className="row between wrap"><div><h3>Manage products</h3><small>{managedProducts?.length || 0} products, including archived items</small></div>
            <Link className="primary" href={'/create?type=product&shop='+id}>Add product</Link></div>
          <ShopProductManager shopId={id} products={managedProducts || []} variants={managedVariants || []} categories={storeCategories}/>
        </div>
        <div id="categories" className="card form"><h3>Categories</h3>{shopCategories?.length ? shopCategories.map(category => <div className="row between" key={category.id}>
          <span>{displayCategoryName(category.name)}</span><form action={perform}><input type="hidden" name="action" value="categoryDelete"/><input type="hidden" name="id" value={category.id}/><input type="hidden" name="shop" value={id}/><button className="secondary">Delete</button></form></div>) : <p>No categories yet.</p>}
          <form action={perform} className="row"><input type="hidden" name="action" value="categoryAdd"/><input type="hidden" name="shop" value={id}/><label>New category<input name="name" maxLength={60} required/></label><button className="primary">Add category</button></form></div>
        <div id="orders"><h3>Recent shop orders</h3>{shopOrders?.length ? shopOrders.map(order => <p key={order.id}><Link href={'/orders/'+order.id}>Order {order.id.slice(0,8)} · {order.status} · {money(order.total_mwk)}</Link></p>) : <Empty>No orders yet.</Empty>}</div>
        <div id="messages"><h3>Messages</h3><p className="muted">In-app messaging is not enabled yet.</p></div>
        <div id="settings"><h3>Shop settings</h3><div className="row wrap"><Link className="secondary" href={'/create?type=shop&shop='+id}>Edit shop details</Link>
          <form action={perform}><input type="hidden" name="action" value="shopStatus"/><input type="hidden" name="id" value={id}/><input type="hidden" name="status" value={privateShop?.status === 'paused' ? 'published' : 'paused'}/>
            <button className="secondary">{privateShop?.status === 'paused' ? 'Resume shop' : 'Pause shop'}</button></form></div></div>
      </section>}
    </>
  } else if (section === 'vehicles') {
    const { data: l } = await db.from('active_listings').select('*').eq('id',id).maybeSingle()
    if (!l) notFound()
    const { data: rating } = await db.from('driver_rating_summary').select('*').eq('driver_id',l.owner_id).eq('rating_group',l.vehicle_type === 'kabaza' ? 'motorbike' : 'car_truck').maybeSingle()
    const { data: contact } = user ? await db.rpc('contact_for',{p_profile:l.owner_id}) : { data: null }
    const phone = typeof contact === 'string' ? contact.replace(/[^+\d]/g,'') : ''
    content = <><div className="crumb"><Link href="/travel">Travel</Link> › Vehicle details</div>
      <div className="hero-photo"><Photo src={l.photo_url} label={l.vehicle_type}/></div>
      <Badge type={l.vehicle_type}/><Heading title={l.origin_rank+' → '+l.destination}/>
      <p>★ {rating ? Number(rating.average_rating).toFixed(1)+' · '+rating.review_count : 'No reviews yet'}</p>
      <p className="price">{money(l.price_mwk)}</p><p>Capacity {l.capacity} · {l.capacity_note}</p>
      {error && <p className="notice">{error}</p>}
      <div className="row wrap">{phone ? <><a className="primary" href={'tel:'+phone}>Call</a><a className="secondary" href={'https://wa.me/'+phone.replace(/\D/g,'')} target="_blank" rel="noreferrer">WhatsApp</a></> :
        <Link className="primary" href={user ? '/me' : '/auth'}>{user ? 'Contact locked · Account' : 'Sign in for contact'}</Link>}
        <Share/></div>
      <section id="booking"><h2>Book</h2><Action action="book" id={id} quantity returnTo={'/vehicles/'+id}>Request booking</Action></section>
    </>
  } else notFound()
  return <Frame searchAction={searchAction} searchPlaceholder={searchPlaceholder} searchValue={searchValue} searchCategory={searchCategory}
    initialUser={user} storefront={frameStorefront} selectedCategory={frameSelectedCategory}>{content}</Frame>
}
