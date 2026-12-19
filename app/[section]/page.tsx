import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Action, Badge, Empty, Heading, money, Photo, ProductTile } from '@/components/UI'
import { catalog, currentUser, likeText, listings } from '@/lib/data'
import { perform } from '@/app/actions'
import { PhotoInput } from '@/components/PhotoInput'
import { ProductWizard } from '@/components/ProductWizard'
import { ShopWizard } from '@/components/ShopWizard'
import { ResaleWizard } from '@/components/ResaleWizard'
import { randomUUID } from 'node:crypto'
import { whatsappDigits } from '@/lib/whatsapp'
import { quoteLines } from '@/lib/pricing'
import { displayShopName, displayShopText } from '@/lib/brand'
import { marketplaceEnabled } from '@/lib/marketplace/config'

type Props = { params: Promise<{ section: string }>, searchParams: Promise<Record<string,string | undefined>> }
const categories = [['Crafts','crafts'],['Fashion','fashion'],['Fresh Food','food'],['Electronics','electronics']]
export default async function Section({ params, searchParams }: Props) {
  const { section } = await params
  const q = await searchParams
  if (section === 'move') redirect('/travel'+(q.tab ? '?tab='+encodeURIComponent(q.tab) : ''))
  let content: React.ReactNode
  let full = false
  if (section === 'shop' || section === 'search') {
    const term = (q.q || '').trim()
    const { products: filtered, error } = await catalog({ query: section === 'search' ? term : undefined, category: q.category })
    const db = (await currentUser()).db
    let shopQuery = db.from('shop_storefront').select('id,name,location,logo_url,story,cover_url,tagline,shop_type,whatsapp').order('created_at',{ascending:false}).limit(100)
    if (term) shopQuery = shopQuery.ilike('name','%'+likeText(term)+'%')
    const { data: shops, error: shopsError } = await shopQuery
    const matchingShops = q.category ? [] : shops || []
    content = <>
      {section === 'shop' ? <>
        <div className="row between"><Heading title="Shop" sub="Discover local shops and products."/><Link className="round" href="/search" aria-label="Search">⌕</Link></div>
        <section className="card form"><h2>DoorStep Warehouse</h2><p>Shop DoorStep’s wholesale supply for your business.</p>
          <Link className="primary" href="/warehouse">Browse warehouse</Link>
          {marketplaceEnabled() && <Link className="secondary" href="/marketplace">Source stock from wholesalers</Link>}</section>
        <section><h2>Categories</h2><div className="category-grid">{categories.map(([label,image]) =>
          <Link key={label} className="category" href={'/search?category='+encodeURIComponent(label)}><Photo src={'/images/'+image+'.png'} label={label}/><strong>{label}</strong></Link>)}</div></section>
      </> : <>
        <Heading title={q.category || 'Search'}/>
        <form className="search-form" action="/search"><input name="q" defaultValue={q.q} placeholder="Search products or shops"/><button className="primary">Search</button></form>
      </>}
      {!q.category && <section><h2>{section === 'shop' ? 'Shops' : 'Matching shops'}</h2>
        {shopsError ? <Empty>Could not load shops. Please try again.</Empty> : matchingShops.length ? <div className="shop-grid">{matchingShops.map(s => {
          const whatsapp = whatsappDigits(s.whatsapp)
          return <article className="card shop-card" key={s.id}>
            <Link className="shop-card-main" href={'/shops/'+s.id}>
              <span className="shop-card-title"><span className="avatar">{s.name.trim().slice(0,2).toUpperCase()}</span><span><strong>{displayShopName(s.name)}</strong><small>{s.location}</small></span></span>
              {s.tagline && <span className="shop-story">{displayShopText(s.name,s.tagline)}</span>}{s.story && <span className="shop-story">{displayShopText(s.name,s.story)}</span>}
              <span className="shop-card-meta">{s.shop_type === 'wholesale' ? 'Wholesale' : 'Retail'} · Visit shop ›</span>
            </Link>
            {whatsapp && <a className="shop-card-whatsapp" href={'https://wa.me/'+whatsapp+'?text='+encodeURIComponent('Hi, I found your shop on DoorStep.')} target="_blank" rel="noreferrer">WhatsApp · {s.whatsapp}</a>}
          </article>
        })}</div> : <Empty>{term ? 'No matching shops.' : 'No shops published yet.'}</Empty>}
      </section>}
      <section><h2>{section === 'shop' ? 'New arrivals' : 'Products'}</h2>
        {error ? <Empty>Could not load products. Please try again.</Empty> : filtered.length ? <div className="product-grid">{filtered.map(p => <ProductTile key={p.id} product={p}/>)}</div> :
          <Empty>{term ? 'No matching products.' : 'No products listed yet. Use + to add a product.'}</Empty>}
      </section>
    </>
  } else if (section === 'travel') {
    const tab = q.tab === 'requests' || q.tab === 'parcels' ? q.tab : 'vehicles'
    const requests = tab !== 'vehicles'
    const result = await listings()
    const { db, user } = await currentUser()
    let requestQuery = db.from('requests').select('*').eq('status','open')
    requestQuery = tab === 'parcels' ? requestQuery.eq('request_type','parcel') : requestQuery.neq('request_type','parcel')
    const { data: rows, error } = requests ? await requestQuery.order('created_at',{ascending:false}).limit(100) : { data: null, error: null }
    const { data: vehicles } = requests && user ? await db.from('vehicles').select('id,vehicle_type,plate').eq('owner_id',user.id) : { data: [] }
    const compatible = (type: string, vehicle: string) => type === 'kabaza_ride' ? vehicle === 'kabaza'
      : type === 'intercity_lift' ? ['car','minibus'].includes(vehicle)
      : type.startsWith('cargo_') ? ['truck_1t','truck_2t','truck_3t'].includes(vehicle) && Number(vehicle[6]) >= Number(type[6]) : true
    content = <>
      <Heading title="Travel" sub="Find a ride, parcel service or cargo load."/>
      {q.error && <p role="alert" className="notice">{q.error}</p>}
      <div className="segments"><Link className={tab === 'vehicles' ? 'selected' : ''} href="/travel">Vehicles</Link><Link className={tab === 'requests' ? 'selected' : ''} href="/travel?tab=requests">Requests</Link><Link className={tab === 'parcels' ? 'selected' : ''} href="/travel?tab=parcels">Parcels</Link></div>
      {requests ? error ? <Empty>Could not load requests.</Empty> : rows?.length ? rows.map(r =>
        <article className="card item" key={r.id}><Badge type={r.request_type}/><h2>{r.origin} → {r.destination}</h2><p>{r.details}</p><small>{new Date(r.needed_at).toLocaleString()}</small><b className="price">{money(r.offer_price_mwk)}</b>
          {user && r.user_id !== user.id && vehicles?.some(v => compatible(r.request_type,v.vehicle_type)) &&
            <form action={perform} className="form"><input type="hidden" name="action" value="acceptRequest"/><input type="hidden" name="id" value={r.id}/>
            <input type="hidden" name="returnTo" value={'/travel?tab='+tab}/><label>Vehicle<select name="vehicle" required defaultValue="">
                <option value="" disabled>Select vehicle</option>{vehicles.filter(v => compatible(r.request_type,v.vehicle_type)).map(v => <option key={v.id} value={v.id}>{v.vehicle_type} · {v.plate}</option>)}
              </select></label><button className="primary">Accept request</button></form>}
        </article>) :
        <Empty>No open requests yet.</Empty> : result.error ? <Empty>Could not load vehicles.</Empty> : result.listings.length ? result.listings.map(l =>
          <Link className="card item vehicle-card" key={l.id} href={'/vehicles/'+l.id}><Photo src={l.photo_url} label={l.vehicle_type}/>
            <div><Badge type={l.vehicle_type}/><h2>{l.origin_rank} → {l.destination}</h2><p className="price">{money(l.price_mwk)}</p>
              <small>★ {l.rating ? Number(l.rating).toFixed(1)+' · '+l.reviews : 'No reviews yet'}</small></div></Link>) : <Empty>No vehicles listed yet.</Empty>}
    </>
  } else if (section === 'resell') {
    const { db, user } = await currentUser()
    if (!user) redirect('/auth?next='+encodeURIComponent('/resell?source='+(q.source || '')))
    if (!q.source || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q.source)) notFound()
    const [{ data: source },{ data: shops },{ data: variants },{ data: photo }] = await Promise.all([
      db.from('product_storefront').select('id,shop_id,title,unit,min_order_qty,price_mwk,min_resale_price_mwk,allow_resale').eq('id',q.source).eq('status','active').maybeSingle(),
      db.from('shops').select('id,name').eq('owner_id',user.id).eq('shop_type','retail').eq('status','published'),
      db.from('product_variants').select('id,label,price_mwk,stock').eq('product_id',q.source).order('created_at'),
      db.from('product_photos').select('url').eq('product_id',q.source).order('sort_order').limit(1).maybeSingle()
    ])
    if (!source || !source.allow_resale) notFound()
    const { data: supplier } = await db.from('shop_storefront').select('shop_type').eq('id',source.shop_id).maybeSingle()
    if (supplier?.shop_type !== 'wholesale') notFound()
    content = <><Heading title="Resell a product" sub="Choose your retail price and fulfillment method."/>
      <ResaleWizard source={source} variants={variants || []} shops={shops || []} photo={photo?.url} error={q.error}/></>
  } else if (section === 'orders' || section === 'me' || section === 'cart' || section === 'create') {
    const { db, user } = await currentUser()
    if (!user) redirect('/auth')
    const error = q.error && <p role="alert" className="notice">{q.error}</p>
    if (section === 'me') {
      const { data: profile } = await db.from('profiles').select('*').eq('id',user.id).maybeSingle()
      const { data: myShops, error: myShopsError } = await db.from('shops').select('id,name,location').eq('owner_id',user.id).order('created_at',{ascending:false})
      content = <><Heading title="Me"/>{error}
        <div className="card"><div className="row"><span className="avatar large">{(profile?.full_name || 'DM').slice(0,2).toUpperCase()}</span><div><h2>{profile?.full_name === 'Doorstep member' ? 'DoorStep member' : profile?.full_name || 'DoorStep member'}</h2><small>{user.email || user.phone}</small></div></div></div>
        <section><h2>Profile</h2><form action={perform} className="card form"><input type="hidden" name="action" value="profile"/><input type="hidden" name="returnTo" value="/me"/>
          <label>Name<input name="name" defaultValue={profile?.full_name || ''} required maxLength={120}/></label>
          <label>Home area<input name="location" defaultValue={profile?.home_area || ''}/></label><button className="primary">Save profile</button></form></section>
        <section><h2>Account</h2>
          <form action={perform}><input type="hidden" name="action" value="signout"/><button className="secondary">Sign out</button></form></section>
        <section><div className="row between"><h2>Your shops</h2><Link className="secondary" href="/create?type=shop">Open a shop</Link></div>
          {myShopsError ? <Empty>Could not load your shops.</Empty> : myShops?.length ? myShops.map(s =>
            <Link className="sheet-link" key={s.id} href={'/shops/'+s.id}>{displayShopName(s.name)} · {s.location} ›</Link>) : <Empty>You have no published shops yet.</Empty>}
        </section>
      </>
    } else if (section === 'orders') {
      const [{data: orders,error: oe},{data: jobs,error: je}] = await Promise.all([
        db.from('orders').select('id,status,total_mwk,created_at,shop_id').order('created_at',{ascending:false}),
        db.from('jobs').select('id,status,price_mwk,created_at').or('customer_id.eq.'+user.id+',driver_id.eq.'+user.id).order('created_at',{ascending:false})
      ])
      content = <><Heading title="Orders"/>{oe || je ? <Empty>Could not load your orders.</Empty> : <>
        <section><h2>Shop orders</h2>{orders?.length ? orders.map(o => <article className="card item" key={o.id}>
          <h3><Link href={'/orders/'+o.id}>Order #{o.id.slice(0,8)} ›</Link></h3><b className="price">{money(o.total_mwk)}</b>
          <div className="timeline">{['ordered','packed','with_courier','arrived','received'].map(s => <span className={s === o.status ? 'current' : ''} key={s}>{s.replaceAll('_',' ')}</span>)}</div><small>Status: {o.status}</small>
        </article>) : <Empty>No shop orders yet.</Empty>}</section>
        <section><h2>Ride and delivery bookings</h2>{jobs?.length ? jobs.map(j => <article className="card item" key={j.id}><h3><Link href={'/jobs/'+j.id}>Booking #{j.id.slice(0,8)} ›</Link></h3><p>{j.status}</p><b className="price">{money(j.price_mwk)}</b></article>) : <Empty>No bookings yet.</Empty>}</section>
      </>}</>
    } else if (section === 'cart') {
      full = true
      const { data: items, error: cartError } = await db.from('cart_items').select('id,qty,product_id,variant_id').eq('user_id',user.id)
      const productIds = [...new Set((items || []).map(i => i.product_id))]
      const [{ data: cartProducts },{ data: cartVariants }] = await Promise.all([
        productIds.length ? db.from('products').select('id,title,shop_id,price_mwk').in('id',productIds) : Promise.resolve({data:[]}),
        productIds.length ? db.from('product_variants').select('id,product_id,label,price_mwk').in('product_id',productIds) : Promise.resolve({data:[]})
      ])
      const shopIds = [...new Set((cartProducts || []).map(p => p.shop_id))]
      const quotes = await quoteLines(db,(items || []).flatMap(item => {
        const product = cartProducts?.find(p => p.id === item.product_id)
        const variant = cartVariants?.find(v => v.id === item.variant_id && v.product_id === item.product_id)
        return product ? [{id:item.id,productId:product.id,shopId:product.shop_id,basePrice:variant?.price_mwk ?? product.price_mwk,quantity:item.qty}] : []
      }))
      const { data: marketTerms, error: termsError } = marketplaceEnabled() && shopIds.length
        ? await db.from('market_shop_terms').select('shop_id,retail_delivery_fee_mwk').in('shop_id',shopIds)
        : {data:[],error:null}
      const { data: managedListings, error: listingError } = marketplaceEnabled() && productIds.length
        ? await db.from('market_listings').select('product_id,shop_id').in('product_id',productIds)
        : {data:[],error:null}
      const managedShops = new Set((managedListings || []).map(row => row.shop_id))
      content = <><Heading title="Shopping cart"/>{error}{cartError ? <Empty>Could not load cart.</Empty> : !items?.length ? <Empty>Your cart is empty. <Link href="/shop">Browse Shop</Link></Empty> : <>
        {(termsError || listingError) && <p className="notice">Delivery quotes are unavailable. Try again before checkout.</p>}
        {items.map(i => { const product = cartProducts?.find(p => p.id === i.product_id); const variant = cartVariants?.find(row => row.id === i.variant_id && row.product_id === i.product_id); return <div className="card item" key={i.id}>
          <strong>{product?.title || 'Product'}</strong>{variant && <p>{variant.label}</p>}<p>{money(quotes.get(i.id) ?? variant?.price_mwk ?? product?.price_mwk ?? 0)} per unit · Quantity {i.qty}</p>
          <Action action="removeCart" id={i.id} secondary returnTo="/cart">Remove</Action></div>})}
        {shopIds.map(shop => {
          const fee = managedShops.has(shop) ? marketTerms?.find(row => row.shop_id === shop)?.retail_delivery_fee_mwk || 0 : 0
          const subtotal = (items || []).filter(item => cartProducts?.find(product => product.id === item.product_id)?.shop_id === shop)
            .reduce((sum,item) => sum+(quotes.get(item.id) || 0)*item.qty,0)
          return <form key={shop} action={perform} className="card form item">
          <h2>Checkout · Shop {shop.slice(0,8)}</h2><input type="hidden" name="action" value="order"/><input type="hidden" name="id" value={shop}/>
          <input type="hidden" name="key" value={randomUUID()}/><input type="hidden" name="returnTo" value="/cart"/>
          <input type="hidden" name="expected_total" value={subtotal+fee}/>
          <label>Delivery address<input name="address" required/></label>
          {managedShops.has(shop) && <p>Delivery {money(fee)} · Total {money(subtotal+fee)}</p>}
          <p>Payment on delivery</p><button className="primary" disabled={!!termsError || !!listingError}>Confirm order</button>
        </form>})}</>}</>
    } else {
      full = true
      const type = ['product','shop','vehicle','request'].includes(q.type || '') ? q.type! : 'product'
      const { data: shops } = await db.from('shops').select('id,name,shop_type').eq('owner_id',user.id)
      let editingShop: import('@/components/ShopWizard').ShopDraft | null = null
      let shopCategories = ''
      let defaultWhatsapp = ''
      if (type === 'shop' && q.shop) {
        if (!/^[0-9a-f-]{36}$/i.test(q.shop)) notFound()
        const { data } = await db.from('shop_storefront').select('id,name,location,story,tagline,shop_type,phone,whatsapp,email,show_phone,show_whatsapp,show_email,sourcing_note').eq('id',q.shop).eq('owner_id',user.id).maybeSingle()
        if (!data) notFound()
        editingShop = data
        const { data: profile } = await db.from('profiles').select('phone_whatsapp').eq('id',user.id).maybeSingle()
        defaultWhatsapp = data.whatsapp || profile?.phone_whatsapp || ''
        editingShop.whatsapp = defaultWhatsapp
        const { data: savedCategories } = await db.from('categories').select('name').eq('shop_id',q.shop).order('sort_order')
        shopCategories = (savedCategories || []).map(category => category.name).join(', ')
        editingShop.categories = shopCategories
      } else if (type === 'shop') {
        const { data: profile } = await db.from('profiles').select('phone_whatsapp').eq('id',user.id).maybeSingle()
        defaultWhatsapp = profile?.phone_whatsapp || ''
      }
      content = <><Heading title={editingShop ? 'Edit shop home page' : {product:'Add product',shop:'Open a shop',vehicle:'List a vehicle',request:'Request a ride/parcel/cargo'}[type]!}/>{error}
        <div className="segments wrap">{['product','shop','vehicle','request'].map(t => <Link className={t === type ? 'selected' : ''} key={t} href={'/create?type='+t}>{t}</Link>)}</div>
        {type === 'shop' ? <ShopWizard initial={editingShop || {whatsapp:defaultWhatsapp}}/> : type === 'product' ?
          <ProductWizard shops={shops || []} defaultShopId={shops?.some(shop => shop.id === q.shop) ? q.shop : shops?.[0]?.id || ''}/> : <form action={perform} className="card form"><input type="hidden" name="action" value={type}/><input type="hidden" name="returnTo" value={'/create?type='+type}/>
          {editingShop && <input type="hidden" name="id" value={editingShop.id}/>}
          {type === 'vehicle' && <><label>Vehicle type<select name="type">{['kabaza','car','minibus','truck_1t','truck_2t','truck_3t'].map(t => <option key={t}>{t}</option>)}</select></label>
            <label>Plate number<input name="plate" required/></label><label>Capacity<input name="capacity" type="number" min="1" required/></label></>}
          {type === 'request' && <><label>Request type<select name="type">{['kabaza_ride','intercity_lift','parcel','cargo_1t','cargo_2t','cargo_3t'].map(t => <option key={t}>{t}</option>)}</select></label>
            <label>Needed at<input type="datetime-local" name="needed" required/></label></>}
          {(type === 'vehicle' || type === 'request') && <><label>Origin<input name="origin" required/></label><label>Destination<input name="destination" required/></label></>}
          {<label>Price (MWK)<input name="price" type="number" min="1" required/></label>}
          {type !== 'vehicle' && <label>Description<textarea name="description"/></label>}
          {type !== 'request' && <PhotoInput label="Photo (optional)"/>}
          <button className="primary">Publish</button>
        </form>}</>
    }
  } else notFound()
  return <Frame full={full}>{content}</Frame>
}
