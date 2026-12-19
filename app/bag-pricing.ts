'use server'

import { createClient } from '@/lib/supabase/server'
import { quoteLines } from '@/lib/pricing'

type GuestLine = { productId: string; variantId: string | null; quantity: number }
type GuestQuote = { prices: number[]; error?: never } | { prices: null; error: string }

export async function quoteGuestBag(lines: GuestLine[]): Promise<GuestQuote> {
  const unavailable = { prices: null, error: 'Could not refresh prices. Please try again.' } as const
  const invalid = { prices: null, error: 'A product is unavailable or below its minimum quantity.' } as const
  if (!Array.isArray(lines) || lines.length > 100 ||
    lines.some(line => !line || typeof line.productId !== 'string' ||
      !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 1000000000)) return invalid
  if (!lines.length) return { prices: [] }

  try {
    const db = await createClient()
    const ids = [...new Set(lines.map(line => line.productId))]
    const [{ data: products, error: productError }, { data: catalog, error: catalogError }] = await Promise.all([
      db.from('product_storefront').select('id,shop_id,min_order_qty,bulk_prices').in('id',ids).eq('status','active'),
      db.from('product_catalog_prices').select('product_id,variant_id,base_price_mwk,price_mwk').in('product_id',ids)
    ])
    if (productError || catalogError || !products || !catalog) return unavailable

    const tiers: { product_id: string; min_qty: number; price_mwk: number }[] = []
    for (const product of products) {
      if (!Array.isArray(product.bulk_prices)) return unavailable
      for (const tier of product.bulk_prices) {
        if (!tier || typeof tier !== 'object' || Array.isArray(tier) ||
          typeof tier.min_qty !== 'number' || typeof tier.price_mwk !== 'number') return unavailable
        tiers.push({ product_id: product.id, min_qty: tier.min_qty, price_mwk: tier.price_mwk })
      }
    }

    const checks = lines.map((line,index) => {
      const product = products.find(row => row.id === line.productId)
      const prices = catalog.filter(row => row.product_id === line.productId)
      const price = prices.find(row => (row.variant_id || null) === (line.variantId || null))
      if (!product || !price || line.quantity < product.min_order_qty) return null
      return {
        id: String(index), productId: product.id, shopId: product.shop_id,
        basePrice: price.base_price_mwk, quantity: line.quantity,
        catalogPrice: price.price_mwk
      }
    })
    if (checks.some(line => !line)) return invalid
    const valid = checks.filter(line => line !== null)
    const quotes = await quoteLines(db,valid.flatMap(line => [
      { ...line, id: line.id + ':base', quantity: 1 },
      { ...line, id: line.id + ':quantity' }
    ]), { tiers, strict: true })

    // Detect a stale or incomplete price calculation before displaying it.
    if (valid.some(line => quotes.get(line.id + ':base') !== line.catalogPrice)) return unavailable
    const prices = valid.map(line => quotes.get(line.id + ':quantity'))
    if (prices.some(price => price === undefined)) return unavailable
    return { prices: prices as number[] }
  } catch {
    return unavailable
  }
}
