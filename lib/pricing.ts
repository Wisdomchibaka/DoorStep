import type { createClient } from '@/lib/supabase/server'
import { calculateUnitPrice, type QuantityPrice } from './unit-pricing'

type Line = { id: string; productId: string; shopId: string; basePrice: number; quantity: number }
type ProductTier = QuantityPrice & { product_id: string }

export async function quoteLines(
  db: Awaited<ReturnType<typeof createClient>>,
  lines: Line[],
  options?: { tiers?: ProductTier[]; strict?: boolean }
) {
  if (!lines.length) return new Map<string,number>()
  const products = [...new Set(lines.map(line => line.productId))]
  const shops = [...new Set(lines.map(line => line.shopId))]
  const now = new Date().toISOString()
  const [{ data: fetchedTiers, error: tierError },{ data: promotions, error: promotionError }] = await Promise.all([
    options?.tiers
      ? Promise.resolve({ data: options.tiers, error: null })
      : db.from('product_price_tiers').select('product_id,min_qty,price_mwk').in('product_id',products).order('min_qty',{ascending:false}),
    db.from('promotions').select('shop_id,product_id,discount_pct').in('shop_id',shops).eq('is_active',true).lte('starts_at',now).gt('ends_at',now)
  ])
  if (options?.strict && (tierError || promotionError)) throw new Error('Could not refresh prices')
  const tiers = fetchedTiers || []
  return new Map(lines.map(line => {
    const productTiers = tiers.filter(row => row.product_id === line.productId)
    const discount = Math.max(0,...(promotions || []).filter(row => row.shop_id === line.shopId && (!row.product_id || row.product_id === line.productId)).map(row => row.discount_pct))
    return [line.id,calculateUnitPrice(line.basePrice,line.quantity,productTiers,discount)]
  }))
}
