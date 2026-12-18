import { createClient } from '@/lib/supabase/server'

export async function catalog() {
  const db = await createClient()
  const [{ data: products, error }, { data: photos }, { data: prices }] = await Promise.all([
    db.from('products').select('id,title,price_mwk,description,shop_id,stock').eq('status','active').order('created_at',{ascending:false}).limit(100),
    db.from('product_photos').select('product_id,url,sort_order').order('sort_order').limit(800),
    db.from('product_catalog_prices').select('product_id,price_mwk').is('variant_id',null).limit(100)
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
