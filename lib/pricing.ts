import type { createClient } from '@/lib/supabase/server'
type Line = { id: string; productId: string; shopId: string; basePrice: number; quantity: number }

export async function quoteLines(
  db: Awaited<ReturnType<typeof createClient>>,
  lines: Line[],
  options?: { strict?: boolean }
) {
  if (!lines.length) return new Map<string,number>()
  const shops = [...new Set(lines.map(line => line.shopId))]
  const now = new Date().toISOString()
  const { data: promotions, error } = await db.from('promotions').select('shop_id,product_id,discount_pct')
    .in('shop_id',shops).eq('is_active',true).lte('starts_at',now).gt('ends_at',now)
  if (options?.strict && error) throw new Error('Could not refresh prices')
  return new Map(lines.map(line => {
    const discount = Math.max(0,...(promotions || []).filter(row => row.shop_id === line.shopId && (!row.product_id || row.product_id === line.productId)).map(row => row.discount_pct))
    return [line.id,Math.max(1,Math.round(line.basePrice*(100-discount)/100))]
  }))
}
