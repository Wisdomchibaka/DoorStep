import type { createClient } from '@/lib/supabase/server'
import { marketplaceEnabled } from './config'

export async function placeMarketplaceSale(
  db: Awaited<ReturnType<typeof createClient>>, buyer: string, shop: string,
  address: string, key: string, expectedTotal: number
) {
  if (!marketplaceEnabled()) return false
  const { data: cart, error: cartError } = await db.from('cart_items').select('product_id').eq('user_id',buyer)
  if (cartError) throw cartError
  const ids = (cart || []).map(row => row.product_id)
  if (!ids.length) return false
  const { data: products, error: productError } = await db.from('products').select('id').eq('shop_id',shop).in('id',ids)
  if (productError) throw productError
  if (!products?.length) return false
  const { data: listings, error } = await db.from('market_listings').select('product_id').in('product_id',products.map(row => row.id))
  if (error) throw error
  if (!listings?.length) return false
  if (!Number.isSafeInteger(expectedTotal) || expectedTotal < 1) throw new Error('Review the current checkout total.')
  const result = await db.rpc('market_place_sale',{p_shop:shop,p_buyer:buyer,p_address:{address},p_key:key,p_expected_total:expectedTotal})
  if (result.error) throw result.error
  return true
}
