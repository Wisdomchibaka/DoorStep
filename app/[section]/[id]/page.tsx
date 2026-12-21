import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Action, Badge, Empty, Heading, money, Photo, ProductTile } from '@/components/UI'
import { Share } from '@/components/Share'
import { catalog, currentUser, listings } from '@/lib/data'
import { OrderDetail } from '@/components/OrderDetail'
import { JobDetail } from '@/components/JobDetail'
import { AddToBag } from '@/components/Bag'
import { ProductGallery } from '@/components/ProductGallery'
import { perform } from '@/app/actions'
import { createClient } from '@/lib/supabase/server'
import { whatsappDigits } from '@/lib/whatsapp'
import { displayShopName, displayShopText } from '@/lib/brand'
import { marketplaceEnabled } from '@/lib/marketplace/config'

export async function generateMetadata({ params }: { params: Promise<{ section: string; id: string }> }): Promise<Metadata> {
  const { section, id } = await params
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
  params: Promise<{ section: string, id: string }>, searchParams: Promise<{ error?: string, q?: string, category?: string, listing?: string }>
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
  if (section === 'orders') return <OrderDetail id={id} error={error}/>
  if (section === 'jobs') return <JobDetail id={id} error={error}/>
  if (section === 'products' && query.listing) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.listing)) notFound()
    const { data: listing } = await db.from('stage_d_retail_listings').select('*')
      .eq('listing_id',query.listing).eq('product_id',id).maybeSingle()
    if (!listing) notFound()
    const [{ data: photos },{ data: shop }] = await Promise.all([
      db.from('product_photos').select('url').eq('product_id',id).order('sort_order'),
      db.from('shop_storefront').select('name,whatsapp,shop_type').eq('id',listing.shop_id).maybeSingle()
    ])
    const minQuantity = Number(listing.min_order_qty || 1)
    const price = Number(listing.retail_price_mwk)
    content = <>
      <div className="crumb"><Link href="/shop">Shop</Link> › {listing.title}</div>
      <ProductGallery photos={photos || []} title={listing.title}/>
      <Heading title={listing.title}/>{error && <p className="notice">{error}</p>}
      <p className="price">{money(price)} / {listing.unit || 'item'}</p>
      {minQuantity > 1 && <p className="badge blue">Minimum order: {minQuantity} {listing.unit || 'items'}</p>}
      <p className="muted">{listing.stock} available at {shop?.name ? displayShopName(shop.name) : 'this shop'}</p>
      <p>{listing.description}</p>
      <section className="product-purchase" aria-label="Purchase options">
        <AddToBag product={{product_id:id,listing_id:listing.listing_id,title:listing.title,price_mwk:price,photo:listing.photo || photos?.[0]?.url || null}}
          authenticated={Boolean(user)} returnTo={'/products/'+id+'?listing='+listing.listing_id} minQuantity={minQuantity} maxQuantity={listing.stock}/>
        <div className="product-secondary-actions">
          {shop?.name && <Link className="secondary" href={'/shops/'+listing.shop_id}>{displayShopName(shop.name)}’s shop</Link>}
          <Share title={listing.title+' · '+(shop?.name ? displayShopName(shop.name) : 'DoorStep')} description={'See '+listing.title+' at '+(shop?.name ? displayShopName(shop.name) : 'this shop')+' on DoorStep.'} url={'/products/'+id+'?listing='+listing.listing_id}/>
        </div>
      </section>
    </>
  } else if (section === 'products') {
    const { data: p } = await db.from('product_storefront').select('*').eq('id',id).eq('status','active').maybeSingle()
    if (!p) notFound()
    const [{ data: photos },{ data: shop },{ data: price },{ data: reviews },{ data: variants }] = await Promise.all([
      db.from('product_photos').select('url').eq('product_id',id).order('sort_order'),
      db.from('shop_storefront').select('name,whatsapp,shop_type').eq('id',p.shop_id).maybeSingle(),
      db.from('product_catalog_prices').select('price_mwk').eq('product_id',id).is('variant_id',null).maybeSingle(),
      db.from('product_reviews').select('rating,comment').eq('product_id',id).eq('is_hidden',false),
      db.from('product_variants').select('id,label,price_mwk,stock').eq('product_id',id).order('created_at')
    ])
    const tiers = Array.isArray(p.bulk_prices) ? p.bulk_prices.flatMap(tier =>
      tier && typeof tier === 'object' && !Array.isArray(tier) && typeof tier.min_qty === 'number' && typeof tier.price_mwk === 'number'
        ? [{min_qty:tier.min_qty,price_mwk:tier.price_mwk}] : []) : []
    const startingPrice = variants?.length ? Math.min(...variants.map(variant => Number(variant.price_mwk))) : Number(price?.price_mwk ?? p.price_mwk)
    content = <>
      <div className="crumb"><Link href="/shop">Shop</Link> › {p.title}</div>
      <ProductGallery photos={photos || []} title={p.title}/>
      <Heading title={p.title}/>{error && <p className="notice">{error}</p>}
      <p className="price">{variants?.length ? 'From '+money(startingPrice) : money(price?.price_mwk ?? p.price_mwk)} / {p.unit || 'item'}</p>
      {Number(p.min_order_qty || 1) > 1 && <p className="badge blue">Minimum order: {p.min_order_qty} {p.unit}</p>}
      {!!tiers?.length && <section className="card"><h2>Bulk prices</h2>{tiers.map((tier,i) => <p key={i}>{tier.min_qty}+ {p.unit}: {money(tier.price_mwk)} each</p>)}</section>}
      <Link className="small-link" href={'/shops/'+p.shop_id}>{shop?.name ? displayShopName(shop.name) : 'View shop'} ›</Link>
      {p.supplier_name && <p className="muted">Supplied by {displayShopName(p.supplier_name)}</p>}
      <p>{p.description}</p>
      <section className="product-purchase" aria-label="Purchase options">
        <AddToBag product={{product_id:id,title:p.title,price_mwk:startingPrice,photo:photos?.[0]?.url || null}} minQuantity={Number(p.min_order_qty || 1)} variants={variants?.map(variant => ({...variant,price_mwk:Number(variant.price_mwk)})) || []} authenticated={Boolean(user)} returnTo={'/products/'+id}/>
        <div className="product-secondary-actions">
          <Action action="save" id={id} secondary returnTo={'/products/'+id}>Save</Action>
          <Share title={p.title+' · '+(shop?.name ? displayShopName(shop.name) : 'DoorStep')} description={'See '+p.title+' from '+(shop?.name ? displayShopName(shop.name) : 'this shop')+' on DoorStep.'} url={'/products/'+id}/>
        </div>
      </section>
      <section><h2>Reviews</h2>{reviews?.length ? reviews.map((r,i) => <div className="card" key={i}>★ {r.rating} · {r.comment}</div>) : <Empty>No reviews yet.</Empty>}</section>
    </>
  } else if (section === 'shops') {
    const [{ data: privateShop },{ data: publicShop },{ data: shopCategories },{ data: rating },{ data: followed }] = await Promise.all([
      user ? db.from('shop_owner_details').select('*').eq('id',id).maybeSingle() : Promise.resolve({data:null}),
      db.from('shop_storefront').select('*').eq('id',id).maybeSingle(),
      db.from('categories').select('id,name,sort_order').eq('shop_id',id).order('sort_order'),
      db.from('shop_rating_summary').select('average_rating,review_count').eq('shop_id',id).maybeSingle(),
      user ? db.from('follows').select('shop_id').eq('user_id',user.id).eq('shop_id',id).maybeSingle() : Promise.resolve({data:null})
    ])
    const shop = privateShop || publicShop
    if (!shop) notFound()
    const selectedCategory = shopCategories?.find(category => category.name === query.category)
    searchAction = '/shops/'+id
    searchPlaceholder = 'Search this shop'
    searchValue = query.q || ''
    searchCategory = selectedCategory?.name || ''
    const { products, error: catalogError } = await catalog({ shopId: id, query:query.q, category:selectedCategory?.name })
    const owner = Boolean(privateShop && user?.id === privateShop.owner_id)
    const phone = shop.phone ? String(shop.phone).replace(/[^+\d]/g,'') : ''
    const whatsapp = whatsappDigits(shop.whatsapp)
    const { data: shopOrders } = owner ? await db.from('orders').select('id,status,total_mwk,created_at').eq('shop_id',id).order('created_at',{ascending:false}).limit(10) : {data:[]}
    const { data: managedProducts } = owner ? await db.from('products').select('id,title,status,allow_resale,resale_paused').eq('shop_id',id).order('created_at',{ascending:false}) : {data:[]}
    content = <><div className="crumb"><Link href="/shop">Shop</Link> › {displayShopName(shop.name)}</div>
      {shop.cover_url && <div className="hero-photo"><Photo src={shop.cover_url} label={displayShopName(shop.name)+' cover'}/></div>}
      <div className="shop-profile-heading">
        {shop.logo_url && <div className="shop-profile-logo"><Photo src={shop.logo_url} label={displayShopName(shop.name)+' logo'}/></div>}
        <div><div className="row wrap"><Heading title={displayShopName(shop.name)} sub={shop.location}/>
          {owner && privateShop?.status !== 'published' && <span className="badge orange">{String(privateShop?.status).toUpperCase()}</span>}
          {owner && privateShop?.approval_status !== 'approved' && <span className="badge orange">
            {privateShop?.approval_status === 'rejected' ? 'REVIEW REQUIRED' : 'PENDING APPROVAL'}
          </span>}</div>
          <small>{rating ? '★ '+Number(rating.average_rating).toFixed(1)+' · '+rating.review_count+' reviews' : 'No reviews yet'}</small></div>
      </div>
      {shop.tagline && <p className="shop-tagline">{displayShopText(shop.name,shop.tagline)}</p>}{shop.story && <p className="shop-description">{displayShopText(shop.name,shop.story)}</p>}
      {shop.sourcing_note && <p className="muted">{shop.sourcing_note}</p>}{error && <p className="notice">{error}</p>}
      {owner && privateShop?.approval_status === 'pending' && <p className="notice">Your shop is private until an administrator approves it.</p>}
      {owner && privateShop?.approval_status === 'rejected' && <p className="notice">Update your shop details and submit again for administrator review.</p>}
      <div className="row wrap shop-contact-actions">
        {phone && <a className="secondary" href={'tel:'+phone}>Call</a>}
        {whatsapp && <a className="secondary whatsapp-contact" href={'https://wa.me/'+whatsapp+'?text='+encodeURIComponent('Hi, I found your shop on DoorStep.')} target="_blank" rel="noreferrer">WhatsApp · {shop.whatsapp}</a>}
        {shop.email && <a className="secondary" href={'mailto:'+shop.email}>Email</a>}
        <Share title={'DoorStep shop · '+displayShopName(shop.name)} description={'Visit '+displayShopName(shop.name)+' on DoorStep.'} url={'/shops/'+id}/>
        {owner ? <><Link className="primary" href={'/create?type=product&shop='+id}>Add a product</Link>
          <Link className="secondary" href={'/create?type=shop&shop='+id}>Edit shop</Link></> :
          user ? <Action action={followed ? 'unfollow' : 'follow'} id={id} returnTo={'/shops/'+id}>{followed ? 'Following · Unfollow' : 'Follow shop'}</Action> :
            <Link className="secondary" href="/auth">Sign in to follow</Link>}
      </div>
      {shopCategories?.length ? <nav className="shop-category-chips" aria-label="Shop categories">
        <Link className={!selectedCategory ? 'selected' : ''} href={'/shops/'+id}>All</Link>
        {shopCategories.map(category => <Link className={selectedCategory?.id === category.id ? 'selected' : ''} key={category.id}
          href={'/shops/'+id+'?category='+encodeURIComponent(category.name)}>{category.name}</Link>)}
      </nav> : null}
      {owner && <section className="seller-dashboard">
        <h2>Seller dashboard</h2><nav className="segments wrap"><a href="#products">Products</a><a href="#categories">Categories</a><a href="#orders">Orders</a><a href="#messages">Messages</a><a href="#settings">Settings</a></nav>
        <div className="card form"><h3>Manage listings</h3>{managedProducts?.length ? managedProducts.map(product =>
          <div className="row between wrap" key={product.id}><div><strong>{product.title}</strong><small> · {product.resale_paused ? 'Resale paused' : product.status}</small></div>
            {shop.shop_type === 'retail' && (product.status === 'draft' || product.resale_paused) &&
              <form action={perform}><input type="hidden" name="action" value="publishResale"/><input type="hidden" name="id" value={product.id}/>
                <input type="hidden" name="shop" value={id}/><input type="hidden" name="returnTo" value={'/shops/'+id}/><button className="primary">Publish resale listing</button></form>}
          </div>) : <p>No listings yet.</p>}</div>
        <div id="categories" className="card form"><h3>Categories</h3>{shopCategories?.length ? shopCategories.map(category => <div className="row between" key={category.id}>
          <span>{category.name}</span><form action={perform}><input type="hidden" name="action" value="categoryDelete"/><input type="hidden" name="id" value={category.id}/><input type="hidden" name="shop" value={id}/><button className="secondary">Delete</button></form></div>) : <p>No categories yet.</p>}
          <form action={perform} className="row"><input type="hidden" name="action" value="categoryAdd"/><input type="hidden" name="shop" value={id}/><label>New category<input name="name" maxLength={60} required/></label><button className="primary">Add category</button></form></div>
        <div id="orders"><h3>Recent shop orders</h3>{shopOrders?.length ? shopOrders.map(order => <p key={order.id}><Link href={'/orders/'+order.id}>Order {order.id.slice(0,8)} · {order.status} · {money(order.total_mwk)}</Link></p>) : <Empty>No orders yet.</Empty>}</div>
        <div id="messages"><h3>Messages</h3><p className="muted">In-app messaging is not enabled yet. Customers can reach you using the contact buttons you made public.</p></div>
        <div id="settings"><h3>Shop settings</h3><div className="row wrap"><Link className="secondary" href={'/create?type=shop&shop='+id}>Edit shop details</Link>
          <form action={perform}><input type="hidden" name="action" value="shopStatus"/><input type="hidden" name="id" value={id}/><input type="hidden" name="status" value={privateShop?.status === 'paused' ? 'published' : 'paused'}/>
            <button className="secondary">{privateShop?.status === 'paused' ? 'Resume shop' : 'Pause shop'}</button></form></div></div>
      </section>}
      <section id="products"><h2>{query.q ? 'Matching products' : 'Products'}</h2>{catalogError ? <div className="card empty">Could not load products.</div> :
        products.length ? <div className="product-grid">{products.map(p => <ProductTile key={p.listing_id || p.id} product={p}/>)}</div> :
          <div className="card empty">{query.q ? 'No matching products.' : 'No products published yet.'}{owner && <> <Link className="shop-link" href={'/create?type=product&shop='+id}>Add your first product ›</Link></>}</div>}</section></>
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
      <section><h2>Book</h2><Action action="book" id={id} quantity returnTo={'/vehicles/'+id}>Request booking</Action></section>
    </>
  } else notFound()
  return <Frame searchAction={searchAction} searchPlaceholder={searchPlaceholder} searchValue={searchValue} searchCategory={searchCategory}>{content}</Frame>
}
