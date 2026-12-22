import { createClient } from '@/lib/supabase/server'
import type { Product } from '@/lib/storefront-types'

export function likeText(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export async function catalog(options: { query?: string, category?: string, shopId?: string } = {}) {
  const db = await createClient()
  const base = () => {
    let query = db.from('product_storefront').select('id,title,price_mwk,description,shop_id,category_id,stock,unit,brand,created_at')
      .eq('status','active').order('created_at',{ascending:false}).limit(options.shopId ? 1000 : 100)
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
  const baseResult = await (
    options.query?.trim()
      ? Promise.all([
          filtered().ilike('title','%'+likeText(options.query.trim())+'%'),
          filtered().ilike('description','%'+likeText(options.query.trim())+'%'),
          filtered().ilike('brand','%'+likeText(options.query.trim())+'%')
        ]).then(results => ({
          data:[...new Map(results.flatMap(result => result.data || []).map(row => [row.id,row])).values()],
          error:results.find(result => result.error)?.error || null
        }))
      : filtered()
  )
  if (baseResult.error) return { error:true, products:[] }
  const baseProducts: Product[] = (baseResult.data || []).map(row => ({
    ...row,
    brand:row.brand || '',
    specs:row.description.replace(/\s+/g,' ').trim(),
    created_at:row.created_at || new Date(0).toISOString(),
    photo:null,
    variants:[]
  }))
  const products = baseProducts
  if (!products.length) return { error:false, products:[] }
  const ids = products.map(p => p.id)
  const [{ data: photos,error: photosError }, { data: prices,error: pricesError }, { data: variantRows,error: variantsError }] = await Promise.all([
    db.from('product_photos').select('product_id,url,sort_order').in('product_id',ids).order('sort_order'),
    db.from('product_catalog_prices').select('product_id,variant_id,price_mwk').in('product_id',ids),
    db.from('product_variants').select('id,product_id,label,price_mwk,stock').in('product_id',ids).order('created_at')
  ])
  if (photosError || pricesError || variantsError) return { error:true, products:[] }
  return { error:false, products: products.map(p => {
    const productVariants = (variantRows || []).filter(row => row.product_id===p.id)
    const productPrices = (prices || []).filter(row => row.product_id===p.id)
    const variantPrices = productPrices.filter(row => row.variant_id !== null).map(row => Number(row.price_mwk))
    const basePrice = productPrices.find(row => row.variant_id === null)?.price_mwk
    return {
      ...p,
      price_mwk:variantPrices.length ? Math.min(...variantPrices) : Number(basePrice ?? p.price_mwk),
      stock: productVariants.length
        ? productVariants.reduce((sum,row) => sum+Number(row.stock),0)
        : p.stock,
      variants: productVariants.map(row => ({
        id:row.id,label:row.label,price_mwk:Number(row.price_mwk),stock:Number(row.stock)
      })),
      photo:p.photo || photos?.find(x => x.product_id===p.id)?.url
    }
  }) }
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
