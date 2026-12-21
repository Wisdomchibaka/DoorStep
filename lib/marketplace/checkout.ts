import type { createClient } from '@/lib/supabase/server'
import { marketplaceEnabled } from './config'

export async function placeMarketplaceSale(
  db: Awaited<ReturnType<typeof createClient>>, buyer: string, shop: string,
  address: string, key: string, expectedTotal: number
) {
  if (!marketplaceEnabled()) return false
  const { data: cart, error: cartError } = await db.from('cart_items').select('market_listing_id').eq('user_id',buyer)
  if (cartError) throw cartError
  const listingIds = (cart || []).flatMap(row => row.market_listing_id ? [row.market_listing_id] : [])
  if (!listingIds.length) return false
  const { data: listings, error } = await db.from('market_listings').select('listing_id')
    .eq('shop_id',shop).in('listing_id',listingIds)
  if (error) throw error
  if (!listings?.length) return false
  if (!Number.isSafeInteger(expectedTotal) || expectedTotal < 1) throw new Error('Review the current checkout total.')
  const result = await db.rpc('market_place_sale',{p_shop:shop,p_buyer:buyer,p_address:{address},p_key:key,p_expected_total:expectedTotal})
  if (result.error) throw result.error
  return true
}
