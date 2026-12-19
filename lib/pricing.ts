import type { createClient } from '@/lib/supabase/server'

type Line = { id: string; productId: string; shopId: string; basePrice: number; quantity: number }

export async function quoteLines(db: Awaited<ReturnType<typeof createClient>>, lines: Line[]) {
  if (!lines.length) return new Map<string,number>()
  const products = [...new Set(lines.map(line => line.productId))]
  const shops = [...new Set(lines.map(line => line.shopId))]
  const now = new Date().toISOString()
  const [{ data: tiers },{ data: promotions }] = await Promise.all([
    db.from('product_price_tiers').select('product_id,min_qty,price_mwk').in('product_id',products).order('min_qty',{ascending:false}),
    db.from('promotions').select('shop_id,product_id,discount_pct').in('shop_id',shops).eq('is_active',true).lte('starts_at',now).gt('ends_at',now)
  ])
  return new Map(lines.map(line => {
    const tier = tiers?.find(row => row.product_id === line.productId && row.min_qty <= line.quantity)
    const discount = Math.max(0,...(promotions || []).filter(row => row.shop_id === line.shopId && (!row.product_id || row.product_id === line.productId)).map(row => row.discount_pct))
    return [line.id,Math.max(1,Math.round((tier?.price_mwk ?? line.basePrice)*(100-discount)/100))]
  }))
}
