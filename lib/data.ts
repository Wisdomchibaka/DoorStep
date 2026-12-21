import { createClient } from '@/lib/supabase/server'
import { marketplaceEnabled } from '@/lib/marketplace/config'

type CatalogProduct = {
  id: string
  listing_id?: string
  title: string
  price_mwk: number
  description: string
  shop_id: string
  stock: number
  unit: string
  min_order_qty: number
  allow_resale: boolean
  supplier_name: string | null
  photo: string | null
}

export function likeText(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export async function catalog(options: { query?: string, category?: string, shopId?: string } = {}) {
  const db = await createClient()
  const base = () => {
    let query = db.from('product_storefront').select('id,title,price_mwk,description,shop_id,stock,unit,min_order_qty,allow_resale,supplier_name')
      .eq('status','active').eq('resale_paused',false).order('created_at',{ascending:false}).limit(100)
    if (options.shopId) query = query.eq('shop_id',options.shopId)
    return query
  }
  let categoryIds: string[] | undefined
  if (options.category) {
    const { data, error } = await db.from('categories').select('id').ilike('name',likeText(options.category))
    if (error) return { error: true, products: [] }
    categoryIds = (data || []).map(c => c.id)
    if (!categoryIds.length) return { error: false, products: [] }
  }
  const filtered = () => categoryIds ? base().in('category_id',categoryIds) : base()
  const [baseResult,listingResult] = await Promise.all([
    options.query?.trim()
      ? Promise.all([
          filtered().ilike('title','%'+likeText(options.query.trim())+'%'),
          filtered().ilike('description','%'+likeText(options.query.trim())+'%')
        ]).then(results => ({
          data:[...new Map(results.flatMap(result => result.data || []).map(row => [row.id,row])).values()],
          error:results.find(result => result.error)?.error || null
        }))
      : filtered(),
    marketplaceEnabled() ? (() => {
      let query = db.from('stage_d_retail_listings')
        .select('listing_id,product_id,shop_id,title,description,retail_price_mwk,stock,unit,min_order_qty,photo,category_id')
      if (options.shopId) query = query.eq('shop_id',options.shopId)
      if (categoryIds) query = query.in('category_id',categoryIds)
      if (options.query?.trim()) {
        const pattern = '%'+likeText(options.query.trim())+'%'
        query = query.or('title.ilike.'+pattern+',description.ilike.'+pattern)
      }
      return query.order('title').limit(100)
    })() : Promise.resolve({data:[],error:null})
  ])
  if (baseResult.error || listingResult.error) return { error:true, products:[] }
  const baseProducts: CatalogProduct[] = (baseResult.data || []).map(row => ({
    ...row,
    photo:null
  }))
  const listingProducts: CatalogProduct[] = (listingResult.data || []).map(row => ({
    id:row.product_id,
    listing_id:row.listing_id,
    title:row.title,
    price_mwk:row.retail_price_mwk,
    description:row.description,
    shop_id:row.shop_id,
    stock:row.stock,
    unit:row.unit || 'item',
    min_order_qty:row.min_order_qty || 1,
    allow_resale:false,
    supplier_name:null,
    photo:row.photo
  }))
  const products = [...baseProducts,...listingProducts].slice(0,100)
  if (!products.length) return { error:false, products:[] }
  const ids = products.map(p => p.id)
  const [{ data: photos }, { data: prices }] = await Promise.all([
    db.from('product_photos').select('product_id,url,sort_order').in('product_id',ids).order('sort_order'),
    db.from('product_catalog_prices').select('product_id,price_mwk').in('product_id',ids).is('variant_id',null)
  ])
  return { error:false, products: products.map(p => ({
    ...p,
    price_mwk:p.listing_id ? p.price_mwk : prices?.find(x => x.product_id===p.id)?.price_mwk ?? p.price_mwk,
    photo:p.photo || photos?.find(x => x.product_id===p.id)?.url
  })) }
}
export async function listings() {
  const db = await createClient()
  const [{ data, error }, { data: ratings }] = await Promise.all([
    db.from('active_listings').select('*').limit(100),
    db.from('driver_rating_summary').select('*')
  ])
  return { error: !!error, listings: (data || []).map(l => {
    const rating = ratings?.find(r => r.driver_id === l.owner_id && r.rating_group === (l.vehicle_type === 'kabaza' ? 'motorbike' : 'car_truck'))
    return { ...l, rating: rating?.average_rating, reviews: rating?.review_count }
  }) }
}
export async function currentUser() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  return { db, user }
}
