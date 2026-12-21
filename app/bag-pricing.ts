'use server'

import { createClient } from '@/lib/supabase/server'
import { quoteLines } from '@/lib/pricing'

type GuestLine = { productId: string; variantId: string | null; listingId?: string | null; quantity: number }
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
    const regularLines = lines.map((line,index) => ({...line,index})).filter(line => !line.listingId)
    const listingLines = lines.map((line,index) => ({...line,index})).filter(line => !!line.listingId)
    const ids = [...new Set(regularLines.map(line => line.productId))]
    const listingIds = [...new Set(listingLines.map(line => line.listingId as string))]
    const [{ data: products, error: productError }, { data: catalog, error: catalogError },{data: listings,error: listingError}] = await Promise.all([
      ids.length ? db.from('product_storefront').select('id,shop_id,min_order_qty,bulk_prices').in('id',ids).eq('status','active') : Promise.resolve({data:[],error:null}),
      ids.length ? db.from('product_catalog_prices').select('product_id,variant_id,base_price_mwk,price_mwk').in('product_id',ids) : Promise.resolve({data:[],error:null}),
      listingIds.length ? db.from('stage_d_retail_listings').select('listing_id,product_id,shop_id,min_order_qty,retail_price_mwk')
        .in('listing_id',listingIds) : Promise.resolve({data:[],error:null})
    ])
    if (productError || catalogError || listingError || !products || !catalog || !listings) return unavailable

    const tiers: { product_id: string; min_qty: number; price_mwk: number }[] = []
    for (const product of products) {
      if (!Array.isArray(product.bulk_prices)) return unavailable
      for (const tier of product.bulk_prices) {
        if (!tier || typeof tier !== 'object' || Array.isArray(tier) ||
          typeof tier.min_qty !== 'number' || typeof tier.price_mwk !== 'number') return unavailable
        tiers.push({ product_id: product.id, min_qty: tier.min_qty, price_mwk: tier.price_mwk })
      }
    }

    const checks = regularLines.map(line => {
      const product = products.find(row => row.id === line.productId)
      const prices = catalog.filter(row => row.product_id === line.productId)
      const price = prices.find(row => (row.variant_id || null) === (line.variantId || null))
      if (!product || !price || line.quantity < product.min_order_qty) return null
      return {
        id: String(line.index), productId: product.id, shopId: product.shop_id,
        basePrice: price.base_price_mwk, quantity: line.quantity,
        catalogPrice: price.price_mwk
      }
    })
    const listingChecks = listingLines.map(line => {
      if (line.variantId) return null
      const listing = listings.find(row => row.listing_id === line.listingId && row.product_id === line.productId)
      if (!listing || line.quantity < (listing.min_order_qty || 1)) return null
      return {
        id:String(line.index), productId:listing.product_id, shopId:listing.shop_id,
        basePrice:listing.retail_price_mwk, quantity:line.quantity
      }
    })
    if (checks.some(line => !line) || listingChecks.some(line => !line)) return invalid
    const valid = checks.filter(line => line !== null)
    const validListings = listingChecks.filter(line => line !== null)
    const quotes = await quoteLines(db,valid.flatMap(line => [
      { ...line, id: line.id + ':base', quantity: 1 },
      { ...line, id: line.id + ':quantity' }
    ]), { tiers, strict: true })
    const listingQuotes = await quoteLines(db,validListings, { tiers: [], strict: true })

    // Detect a stale or incomplete price calculation before displaying it.
    if (valid.some(line => quotes.get(line.id + ':base') !== line.catalogPrice)) return unavailable
    const prices = new Array<number | undefined>(lines.length)
    for (const line of valid) prices[Number(line.id)] = quotes.get(line.id + ':quantity')
    for (const line of validListings) prices[Number(line.id)] = listingQuotes.get(line.id)
    if (prices.some(price => price === undefined)) return unavailable
    return { prices: prices as number[] }
  } catch {
    return unavailable
  }
}
