import { createClient } from '@/lib/supabase/server'
import type { Product } from '@/lib/storefront-types'

export function likeText(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}

export async function catalog(options: {
  query?: string
  category?: string
  categoryId?: string
  shopId?: string
  brand?: string
  inStock?: boolean
  pickup?: boolean
  minPrice?: number
  maxPrice?: number
  sort?: string
  page?: number
} = {}) {
  const db = await createClient()
  const pageSize = 24
  type CatalogRow = Pick<Product,
    'id'|'shop_id'|'category_id'|'title'|'description'|'price_mwk'|'base_price_mwk'|'stock'|'created_at'|'unit'|'brand'
  > & { total_count?: number }
  let rows: CatalogRow[] = []
  let totalCount = 0

  if (options.shopId) {
    const page = Math.max(1,Math.floor(options.page || 1))
    const { data, error } = await db.rpc('shop_catalog_page',{
      p_shop:options.shopId,
      p_query:options.query?.trim() || null,
      p_category:options.categoryId || null,
      p_brand:options.brand?.trim() || null,
      p_in_stock:Boolean(options.inStock),
      p_pickup:Boolean(options.pickup),
      p_min_price:options.minPrice ?? null,
      p_max_price:options.maxPrice ?? null,
      p_sort:options.sort || 'newest',
      p_limit:pageSize,
      p_offset:(page-1)*pageSize
    })
    if (error) return { error:true, products:[], totalCount:0, pageSize }
    rows = data || []
    totalCount = Number(rows[0]?.total_count || 0)
  } else {
    const base = () => db.from('product_storefront')
      .select('id,title,price_mwk,description,shop_id,category_id,stock,unit,brand,created_at')
      .eq('status','active').order('created_at',{ascending:false}).limit(100)
    let categoryIds: string[] | undefined
    if (options.category) {
      const { data, error } = await db.from('category_storefront').select('id').ilike('name',likeText(options.category))
      if (error) return { error:true, products:[], totalCount:0, pageSize }
      categoryIds = (data || []).map(category => category.id)
      if (!categoryIds.length) return { error:false, products:[], totalCount:0, pageSize }
    }
    const filtered = () => categoryIds ? base().in('category_id',categoryIds) : base()
    const result = await (
      options.query?.trim()
        ? Promise.all([
            filtered().ilike('title','%'+likeText(options.query.trim())+'%'),
            filtered().ilike('description','%'+likeText(options.query.trim())+'%'),
            filtered().ilike('brand','%'+likeText(options.query.trim())+'%')
          ]).then(results => ({
            data:[...new Map(results.flatMap(item => item.data || []).map(row => [row.id,row])).values()],
            error:results.find(item => item.error)?.error || null
          }))
        : filtered()
    )
    if (result.error) return { error:true, products:[], totalCount:0, pageSize }
    rows = (result.data || []).map(row => ({...row,base_price_mwk:row.price_mwk}))
    totalCount = rows.length
  }

  if (!rows.length) return { error:false, products:[], totalCount, pageSize }
  const products: Product[] = rows.map(row => ({
    id:row.id,
    shop_id:row.shop_id,
    category_id:row.category_id,
    title:row.title,
    description:row.description,
    specs:row.description.replace(/\s+/g,' ').trim(),
    price_mwk:Number(row.price_mwk),
    base_price_mwk:Number(row.base_price_mwk),
    stock:Number(row.stock),
    average_rating:null,
    review_count:0,
    unit:row.unit || '',
    brand:row.brand || '',
    created_at:row.created_at,
    photo:null,
    variants:[]
  }))
  const ids = products.map(product => product.id)
  const [{ data: photos,error: photosError },{ data: prices,error: pricesError },
    { data: variantRows,error: variantsError },{ data: ratings,error: ratingsError }] = await Promise.all([
    db.from('product_photos').select('product_id,url,sort_order').in('product_id',ids).order('sort_order'),
    db.from('product_catalog_prices').select('product_id,variant_id,price_mwk,base_price_mwk').in('product_id',ids),
    db.from('product_options').select('id,product_id,label,price_mwk,stock').in('product_id',ids).order('created_at'),
    db.from('product_rating_summary').select('product_id,average_rating,review_count').in('product_id',ids)
  ])
  if (photosError || pricesError || variantsError || ratingsError)
    return { error:true, products:[], totalCount:0, pageSize }
  return {
    error:false,
    totalCount,
    pageSize,
    products:products.map(product => {
      const productVariants = (variantRows || []).filter(row => row.product_id===product.id)
      const productPrices = (prices || []).filter(row => row.product_id===product.id)
      const relevantPrices = productPrices.filter(row => productVariants.length
        ? row.variant_id !== null
        : row.variant_id === null)
      const variantPrices = relevantPrices.map(row => Number(row.price_mwk))
      const basePrices = relevantPrices.map(row => Number(row.base_price_mwk)).filter(Number.isFinite)
      const currentPrices = relevantPrices.map(row => Number(row.price_mwk)).filter(Number.isFinite)
      const rating = ratings?.find(row => row.product_id===product.id)
      return {
        ...product,
        price_mwk:variantPrices.length ? Math.min(...variantPrices) : Math.min(...currentPrices,product.price_mwk),
        base_price_mwk:basePrices.length ? Math.min(...basePrices) : product.base_price_mwk,
        stock:productVariants.length
          ? productVariants.reduce((sum,row) => sum+Number(row.stock),0)
          : product.stock,
        average_rating:rating ? Number(rating.average_rating) : null,
        review_count:Number(rating?.review_count || 0),
        variants:productVariants.map(row => ({
          id:row.id,label:row.label,price_mwk:Number(row.price_mwk),stock:Number(row.stock)
        })),
        photo:photos?.find(photo => photo.product_id===product.id)?.url || null
      }
    })
  }
}
export async function listings() {
  const db = await createClient()
  const [{ data, error }, { data: ratings, error: ratingsError }] = await Promise.all([
    db.from('active_listings').select('*').limit(100),
    db.from('driver_rating_summary').select('*')
  ])
  const ownerIds = [...new Set((data || []).map(listing => listing.owner_id).filter((id): id is string => Boolean(id)))]
  const { data: profiles, error: profilesError } = ownerIds.length
    ? await db.from('public_profiles').select('id,full_name,avatar_url,is_verified').in('id',ownerIds)
    : {data:[],error:null}
  return { error: !!error || !!ratingsError || !!profilesError, listings: (data || []).map(l => {
    const rating = ratings?.find(r => r.driver_id === l.owner_id && r.rating_group === (l.vehicle_type === 'kabaza' ? 'motorbike' : 'car_truck'))
    const driver = profiles?.find(profile => profile.id === l.owner_id) || null
    return { ...l, driver, rating: rating?.average_rating, reviews: rating?.review_count }
  }) }
}
export async function currentUser() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  return { db, user }
}
