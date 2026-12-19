import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Action, Badge, Empty, Heading, money, Photo, ProductTile } from '@/components/UI'
import { Share } from '@/components/Share'
import { catalog, currentUser, listings } from '@/lib/data'
import { OrderDetail } from '@/components/OrderDetail'
import { JobDetail } from '@/components/JobDetail'
import { AddToBag } from '@/components/Bag'

export default async function Detail({ params, searchParams }: {
  params: Promise<{ section: string, id: string }>, searchParams: Promise<{ error?: string }>
}) {
  const { section, id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()
  const { db, user } = await currentUser()
  const error = (await searchParams).error
  let content: React.ReactNode
  if (section === 'orders') return <OrderDetail id={id} error={error}/>
  if (section === 'jobs') return <JobDetail id={id} error={error}/>
  if (section === 'products') {
    const { data: p } = await db.from('products').select('*').eq('id',id).eq('status','active').maybeSingle()
    if (!p) notFound()
    const [{ data: photos },{ data: shop },{ data: price },{ data: reviews }] = await Promise.all([
      db.from('product_photos').select('url').eq('product_id',id).order('sort_order'),
      db.from('shops').select('name').eq('id',p.shop_id).maybeSingle(),
      db.from('product_catalog_prices').select('price_mwk').eq('product_id',id).is('variant_id',null).maybeSingle(),
      db.from('product_reviews').select('rating,comment').eq('product_id',id).eq('is_hidden',false)
    ])
    content = <>
      <div className="crumb"><Link href="/shop">Shop</Link> › {p.title}</div>
      <div className="hero-photo"><Photo src={photos?.[0]?.url} label={p.title}/></div>
      <Heading title={p.title}/>{error && <p className="notice">{error}</p>}
      <p className="price">{money(price?.price_mwk ?? p.price_mwk)}</p>
      <Link className="small-link" href={'/shops/'+p.shop_id}>{shop?.name || 'View shop'} ›</Link>
      <p>{p.description}</p>
      <div className="row wrap"><AddToBag product={{product_id:id,title:p.title,price_mwk:Number(price?.price_mwk ?? p.price_mwk),photo:photos?.[0]?.url || null}} authenticated={Boolean(user)} returnTo={'/products/'+id}/>
        <Action action="save" id={id} secondary returnTo={'/products/'+id}>Save</Action></div>
      <section><h2>Reviews</h2>{reviews?.length ? reviews.map((r,i) => <div className="card" key={i}>★ {r.rating} · {r.comment}</div>) : <Empty>No reviews yet.</Empty>}</section>
    </>
  } else if (section === 'shops') {
    const { data: shop } = await db.from('shops').select('*').eq('id',id).maybeSingle()
    if (!shop) notFound()
    const { products, error: catalogError } = await catalog({ shopId: id })
    const owner = user?.id === shop.owner_id
    content = <><div className="crumb"><Link href="/shop">Shop</Link> › {shop.name}</div>
      {shop.cover_url && <div className="hero-photo"><Photo src={shop.cover_url} label={shop.name+' cover'}/></div>}
      <div className="shop-profile-heading">
        {shop.logo_url && <div className="shop-profile-logo"><Photo src={shop.logo_url} label={shop.name+' logo'}/></div>}
        <Heading title={shop.name} sub={shop.location}/>
      </div>
      {shop.story && <p className="shop-description">{shop.story}</p>}{error && <p className="notice">{error}</p>}
      {owner ? <div className="row wrap"><Link className="primary" href={'/create?type=product&shop='+id}>Add a product</Link>
        <Link className="secondary" href={'/create?type=shop&shop='+id}>Edit shop home page</Link></div> :
        <Action action="follow" id={id} returnTo={'/shops/'+id}>Follow shop</Action>}
      <section><h2>Products</h2>{catalogError ? <div className="card empty">Could not load products.</div> :
        products.length ? <div className="product-grid">{products.map(p => <ProductTile key={p.id} product={p}/>)}</div> :
          <div className="card empty">No products published yet.{owner && <> <Link className="shop-link" href={'/create?type=product&shop='+id}>Add your first product ›</Link></>}</div>}</section></>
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
  return <Frame>{content}</Frame>
}
