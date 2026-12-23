import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Action, Badge, Empty, Heading, money, Photo, ProductTile } from '@/components/UI'
import { catalog, currentUser, likeText, listings } from '@/lib/data'
import { perform } from '@/app/actions'
import { PhotoInput } from '@/components/PhotoInput'
import { ProductWizard } from '@/components/ProductWizard'
import { ShopWizard } from '@/components/ShopWizard'
import { randomUUID } from 'node:crypto'
import { quoteLines } from '@/lib/pricing'
import { displayShopName, displayShopText } from '@/lib/brand'

type Props = { params: Promise<{ section: string }>, searchParams: Promise<Record<string,string | undefined>> }
const categories = [['Crafts','crafts'],['Fashion','fashion'],['Fresh Food','food'],['Electronics','electronics']]
export default async function Section({ params, searchParams }: Props) {
  const { section } = await params
  const q = await searchParams
  const searchValue = section === 'search' ? (q.q || '') : ''
  if (section === 'move') redirect('/travel'+(q.tab ? '?tab='+encodeURIComponent(q.tab) : ''))
  let content: React.ReactNode
  let full = false
  let frameUser: Awaited<ReturnType<typeof currentUser>>['user'] | undefined
  if (section === 'shop' || section === 'search') {
    const term = (q.q || '').trim()
    const [catalogResult, userResult] = await Promise.all([
      catalog({ query: section === 'search' ? term : undefined, category: q.category }),
      currentUser()
    ])
    const { products: filtered, error } = catalogResult
    const { db, user } = userResult
    frameUser = user
    const { data: categoryShops,error: categoryShopError } = q.category
      ? await db.from('category_storefront').select('shop_id').ilike('name',likeText(q.category))
      : {data:null,error:null}
    let shopQuery = db.from('shop_storefront').select('id,name,location,logo_url,story,cover_url,tagline').order('created_at',{ascending:false}).limit(100)
    if (term) shopQuery = shopQuery.ilike('name','%'+likeText(term)+'%')
    if (q.category && categoryShops?.length) shopQuery = shopQuery.in('id',[...new Set(categoryShops.map(row => row.shop_id))])
    const { data: shops, error: shopQueryError } = q.category && !categoryShopError && !categoryShops?.length
      ? {data:[],error:null} : await shopQuery
    const shopsError = categoryShopError || shopQueryError
    const matchingShops = shops || []
    const directoryUrl = () => {
      const params = [
        section === 'search' && term ? 'q='+encodeURIComponent(term) : '',
        q.category ? 'category='+encodeURIComponent(q.category) : ''
      ].filter(Boolean).join('&')
      return (section === 'shop' ? '/shop' : '/search')+(params ? '?'+params : '')
    }
    content = <>
      {section === 'shop' ? <>
        <Heading title="Shop" sub="Discover local shops and products."/>
        <section><h2>Categories</h2><div className="category-grid">{categories.map(([label,image]) =>
          <Link key={label} className="category" href={'/search?category='+encodeURIComponent(label)}><Photo src={'/images/'+image+'.png'} label={label}/><strong>{label}</strong></Link>)}</div></section>
      </> : <>
        <Heading title={q.category || (term ? 'Search results' : 'Search')}/>
      </>}
      {!q.category && <section><h2>{section === 'shop' ? 'Shops' : 'Matching shops'}</h2>
        {shopsError ? <Empty>Could not load shops. Please try again.</Empty> : matchingShops.length ? <div className="shop-grid">{matchingShops.map(s =>
          <Link className="card shop-card" href={'/shops/'+s.id} key={s.id}>
            <span className="shop-card-cover">
              {s.cover_url && <img src={s.cover_url} alt="" className="shop-card-cover-image"/>}
              <span className="shop-card-cover-shade" aria-hidden="true"/>
              <span className="shop-card-logo">
                {s.logo_url
                  ? <img src={s.logo_url} alt="" />
                  : <span aria-hidden="true">{s.name.trim().slice(0,2).toUpperCase()}</span>}
              </span>
            </span>
            <span className="shop-card-body">
              <span className="shop-card-heading">
                <span className="shop-card-identity">
                  <strong>{displayShopName(s.name)}</strong>
                  {s.location && <small className="shop-card-location">{s.location}</small>}
                </span>
                <span className="shop-card-open" aria-hidden="true">↗</span>
              </span>
              {(s.tagline || s.story) && <span className="shop-story">{displayShopText(s.name,s.tagline || s.story || '')}</span>}
              <span className="shop-card-meta">Visit shop <span aria-hidden="true">→</span></span>
            </span>
          </Link>
        )}</div> : <Empty>{term ? 'No matching shops.' : 'No shops published yet.'}</Empty>}
      </section>}
      <section><h2>{section === 'shop' ? 'New arrivals' : 'Products'}</h2>
        {error ? <Empty>Could not load products. Please try again.</Empty> : filtered.length ? <div className="product-grid">{filtered.map(p => <ProductTile key={p.id} product={p}/>)}</div> :
          <Empty>{term ? 'No matching products.' : 'No products listed yet. Use + to add a product.'}</Empty>}
      </section>
    </>
  } else if (section === 'travel') {
    const tab = q.tab === 'requests' || q.tab === 'parcels' ? q.tab : 'vehicles'
    const requests = tab !== 'vehicles'
    const [result, userResult] = await Promise.all([listings(), currentUser()])
    const { db, user } = userResult
    frameUser = user
    let requestQuery = db.from('requests').select('*').eq('status','open')
    requestQuery = tab === 'parcels' ? requestQuery.eq('request_type','parcel') : requestQuery.neq('request_type','parcel')
    const { data: rows, error } = requests ? await requestQuery.order('created_at',{ascending:false}).limit(100) : { data: null, error: null }
    const { data: vehicles } = requests && user ? await db.from('vehicles').select('id,vehicle_type,plate').eq('owner_id',user.id) : { data: [] }
    const requestIds = (rows || []).map(row => row.id)
    const { data: rideOffers } = requests && user && requestIds.length
      ? await db.from('ride_offers').select('id,request_id,provider_id,amount_mwk,status,message').in('request_id',requestIds).order('created_at',{ascending:false})
      : {data:[]}
    const compatible = (type: string, vehicle: string) => type === 'kabaza_ride' ? vehicle === 'kabaza'
      : type === 'intercity_lift' ? ['car','minibus'].includes(vehicle)
      : type.startsWith('cargo_') ? ['truck_1t','truck_2t','truck_3t'].includes(vehicle) && Number(vehicle[6]) >= Number(type[6]) : true
    content = <>
      <Heading title="Travel" sub="Find a ride, parcel service or cargo load."/>
      {q.error && <p role="alert" className="notice">{q.error}</p>}
      <div className="segments"><Link className={tab === 'vehicles' ? 'selected' : ''} href="/travel">Vehicles</Link><Link className={tab === 'requests' ? 'selected' : ''} href="/travel?tab=requests">Requests</Link><Link className={tab === 'parcels' ? 'selected' : ''} href="/travel?tab=parcels">Parcels</Link></div>
      {requests ? error ? <Empty>Could not load requests.</Empty> : rows?.length ? rows.map(r =>
        <article className="card item" key={r.id}><Badge type={r.request_type}/><h2>{r.origin} → {r.destination}</h2><p>{r.details}</p><small>{new Date(r.needed_at).toLocaleString()} · {r.passengers || 1} passenger(s)</small>
          {r.proposed_price_mwk ? <b className="price">Customer proposes {money(r.proposed_price_mwk)}</b> : <p className="muted">Fare open for negotiation</p>}
          {user && r.user_id === user.id && (rideOffers || []).filter(offer => offer.request_id===r.id).length > 0 &&
            <div className="card form"><h3>Fare offers</h3>{(rideOffers || []).filter(offer => offer.request_id===r.id).map(offer =>
              <div className="row between wrap" key={offer.id}><div><b>{money(offer.amount_mwk)}</b><p>{offer.message || 'No message'}</p><small>{offer.status}</small></div>
                {offer.status==='proposed' || offer.status==='countered' ?
                  <div className="row wrap"><form action={perform}>
                    <input type="hidden" name="action" value="acceptRideOffer"/><input type="hidden" name="id" value={offer.id}/>
                    <button className="primary">Accept fare</button></form>
                    <form action={perform} className="form"><input type="hidden" name="action" value="counterRideOffer"/>
                      <input type="hidden" name="id" value={offer.id}/><label>Counter fare (MWK)<input name="amount" type="number" min="1" required/></label>
                      <button className="secondary">Counteroffer</button></form></div> : null}</div>)}</div>}
          {user && r.user_id !== user.id && vehicles?.some(v => compatible(r.request_type,v.vehicle_type)) &&
            <form action={perform} className="form"><input type="hidden" name="action" value="offerRide"/><input type="hidden" name="id" value={r.id}/>
            <label>Vehicle<select name="vehicle" required defaultValue="">
                <option value="" disabled>Select vehicle</option>{vehicles.filter(v => compatible(r.request_type,v.vehicle_type)).map(v => <option key={v.id} value={v.id}>{v.vehicle_type} · {v.plate}</option>)}
              </select></label><label>Your fare (MWK)<input name="amount" type="number" min="1" required/></label>
              <label>Message (optional)<input name="message" maxLength={500}/></label><button className="primary">Send offer</button></form>}
        </article>) :
        <Empty>No open requests yet.</Empty> : result.error ? <Empty>Could not load vehicles.</Empty> : result.listings.length ? result.listings.map(l =>
          <Link className="card item vehicle-card" key={l.id} href={'/vehicles/'+l.id}><Photo src={l.photo_url} label={l.vehicle_type}/>
            <div><Badge type={l.vehicle_type}/><h2>{l.origin_rank} → {l.destination}</h2><p className="price">{money(l.price_mwk)}</p>
              <small>★ {l.rating ? Number(l.rating).toFixed(1)+' · '+l.reviews : 'No reviews yet'}</small></div></Link>) : <Empty>No vehicles listed yet.</Empty>}
    </>
  } else if (section === 'orders' || section === 'me' || section === 'cart' || section === 'create') {
    const { db, user } = await currentUser()
    if (!user) redirect('/auth')
    frameUser = user
    const error = q.error && <p role="alert" className="notice">{q.error}</p>
    if (section === 'me') {
      const [{ data: profile },{ data: myShops,error: myShopsError }] = await Promise.all([
        db.from('profiles').select('*').eq('id',user.id).maybeSingle(),
        db.from('shop_owner_details').select('id,name,location').eq('owner_id',user.id).order('created_at',{ascending:false})
      ])
      const profileName = profile?.full_name && profile.full_name !== 'Doorstep member'
        ? profile.full_name
        : String(user.user_metadata.full_name || user.user_metadata.name || user.email?.split('@')[0] || 'Me')
      content = <><Heading title={profileName}/>{error}
        <div className="card"><div className="row"><span className="avatar large">{profileName.slice(0,2).toUpperCase()}</span><div><h2>{profileName}</h2><small>{user.email || user.phone}</small></div></div></div>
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
        productIds.length ? db.from('product_storefront').select('id,title,shop_id,price_mwk').in('id',productIds) : Promise.resolve({data:[]}),
        productIds.length ? db.from('product_options').select('id,product_id,label,price_mwk').in('product_id',productIds) : Promise.resolve({data:[]})
      ])
      const lines = (items || []).flatMap(item => {
        const product = cartProducts?.find(p => p.id === item.product_id)
        const variant = cartVariants?.find(v => v.id === item.variant_id && v.product_id === item.product_id)
        return product ? [{id:item.id,productId:product.id,shopId:product.shop_id,basePrice:variant?.price_mwk ?? product.price_mwk,quantity:item.qty}] : []
      })
      const quotes = await quoteLines(db,lines)
      const shopIds = [...new Set((cartProducts || []).map(p => p.shop_id))]
      content = <><Heading title="Shopping cart"/>{error}{cartError ? <Empty>Could not load cart.</Empty> : !items?.length ? <Empty>Your cart is empty. <Link href="/shop">Browse Shop</Link></Empty> : <>
        {items.map(i => { const product = cartProducts?.find(p => p.id === i.product_id); const variant = cartVariants?.find(row => row.id === i.variant_id && row.product_id === i.product_id); return <div className="card item" key={i.id}>
          <strong>{product?.title || 'Product'}</strong>{variant && <p>{variant.label}</p>}<p>{money(variant?.price_mwk ?? product?.price_mwk ?? 0)} · Quantity {i.qty}</p>
          <Action action="removeCart" id={i.id} secondary returnTo="/cart">Remove</Action></div>})}
        {shopIds.map(shop => {
          const subtotal = (items || []).filter(item => cartProducts?.find(product => product.id === item.product_id)?.shop_id === shop)
            .reduce((sum,item) => sum+(quotes.get(item.id) || 0)*item.qty,0)
          return <form key={shop} action={perform} className="card form item">
          <h2>Checkout · Shop {shop.slice(0,8)}</h2><input type="hidden" name="action" value="order"/><input type="hidden" name="id" value={shop}/>
          <input type="hidden" name="key" value={randomUUID()}/><input type="hidden" name="returnTo" value="/cart"/>
          <input type="hidden" name="expected_total" value={subtotal}/>
          <label>Delivery address<input name="address" required/></label>
          <p>Subtotal {money(subtotal)} · Delivery calculated at checkout</p>
          <p>Payment on delivery</p><button className="primary" disabled={subtotal < 1}>Confirm order</button>
        </form>})}</>}</>
    } else {
      full = true
      const type = ['product','shop','vehicle','request'].includes(q.type || '') ? q.type! : 'product'
      const { data: shops } = await db.from('shop_owner_details').select('id,name').eq('owner_id',user.id)
      let editingShop: import('@/components/ShopWizard').ShopDraft | null = null
      let shopCategories = ''
      let defaultWhatsapp = ''
      if (type === 'shop' && q.shop) {
        if (!/^[0-9a-f-]{36}$/i.test(q.shop)) notFound()
        const { data } = await db.from('shop_owner_details').select('*').eq('id',q.shop).eq('owner_id',user.id).maybeSingle()
        if (!data) notFound()
        const { data: profile } = await db.from('profiles').select('phone_whatsapp').eq('id',user.id).maybeSingle()
        defaultWhatsapp = data.whatsapp || profile?.phone_whatsapp || ''
        const { data: savedCategories } = await db.from('category_storefront').select('name').eq('shop_id',q.shop).order('sort_order')
        shopCategories = (savedCategories || []).map(category => category.name).join(', ')
        editingShop = {...data,whatsapp:defaultWhatsapp,categories:shopCategories}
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
          {type === 'vehicle' && <label>Price (MWK)<input name="price" type="number" min="1" required/></label>}
          {type === 'request' && <><label>Passengers (where applicable)<input name="passengers" type="number" min="1" max="20" defaultValue="1"/></label>
            <label>Proposed price (MWK, optional)<input name="price" type="number" min="1"/></label></>}
          {type !== 'vehicle' && <label>Description<textarea name="description"/></label>}
          {type !== 'request' && <PhotoInput label="Photo (optional)"/>}
          <button className="primary">Publish</button>
        </form>}</>
    }
  } else notFound()
  return <Frame full={full} searchValue={searchValue} initialUser={frameUser}>{content}</Frame>
}
