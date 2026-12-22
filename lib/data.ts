import { createClient } from '@/lib/supabase/server'
import { wholesaleEnabled } from '@/lib/features'

export function likeText(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export async function catalog(options: { query?: string, category?: string, shopId?: string } = {}) {
  const db = await createClient()
  let retailShopIds: string[] | undefined
  if (!wholesaleEnabled) {
    const { data: shops, error } = await db.from('shops').select('id').eq('shop_type','retail').eq('status','published').limit(500)
    if (error) return { error: true, products: [] }
    retailShopIds = (shops || []).map(shop => shop.id)
    if (!retailShopIds.length || options.shopId && !retailShopIds.includes(options.shopId)) return { error: false, products: [] }
  }
  const base = () => {
    let query = db.from('products').select('id,title,price_mwk,description,shop_id,stock')
      .eq('status','active').order('created_at',{ascending:false}).limit(100)
    if (retailShopIds) query = query.in('shop_id',retailShopIds)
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
  let products
  let error = false
  if (options.query?.trim()) {
    const pattern = '%'+likeText(options.query.trim())+'%'
    const results = await Promise.all([filtered().ilike('title',pattern),filtered().ilike('description',pattern)])
    error = results.some(r => !!r.error)
    products = [...new Map(results.flatMap(r => r.data || []).map(p => [p.id,p])).values()].slice(0,100)
  } else {
    const result = await filtered()
    error = !!result.error
    products = result.data || []
  }
  if (error || !products.length) return { error, products: [] }
  const ids = products.map(p => p.id)
  const [{ data: photos }, { data: prices }] = await Promise.all([
    db.from('product_photos').select('product_id,url,sort_order').in('product_id',ids).order('sort_order'),
    db.from('product_catalog_prices').select('product_id,price_mwk').in('product_id',ids).is('variant_id',null)
  ])
  return { error: !!error, products: (products || []).map(p => ({
    ...p, price_mwk: prices?.find(x => x.product_id === p.id)?.price_mwk ?? p.price_mwk,
    photo: photos?.find(x => x.product_id === p.id)?.url
  })) }
}
export async function listings() {
  const db = await createClient()
  const { data, error } = await db.from('active_listings').select('*').limit(100)
  const { data: ratings } = await db.from('driver_rating_summary').select('*')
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

