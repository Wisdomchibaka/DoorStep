import { createClient } from '@/lib/supabase/server'
import { groupCheckoutLines, type CheckoutLine } from '@/lib/checkout-quote'

type DatabaseClient = Awaited<ReturnType<typeof createClient>>

export async function getCheckoutCart(db: DatabaseClient, userId: string) {
  const { data: cart, error: cartError } = await db.from('cart_items').select('id,product_id,variant_id,qty')
    .eq('user_id',userId).order('id')
  if (cartError) return { groups:[], error:true }
  if (!cart?.length) return { groups:[], error:false }
  const ids = [...new Set<string>(cart.map((row: {product_id:string}) => row.product_id))]
  const [{ data: products, error: productError }, { data: variants, error: variantError }, { data: prices, error: priceError }] = await Promise.all([
    db.from('products').select('id,shop_id,title,price_mwk,stock,status').in('id',ids),
    db.from('product_variants').select('id,product_id,label,price_mwk,stock').in('product_id',ids),
    db.from('product_catalog_prices').select('product_id,variant_id,price_mwk').in('product_id',ids)
  ])
  if (productError || variantError || priceError) return { groups:[], error:true }
  const shopIds = [...new Set<string>((products || []).map((row: {shop_id:string}) => row.shop_id))]
  const { data: shops, error: shopError } = shopIds.length
    ? await db.from('shop_storefront').select('id,name').in('id',shopIds).eq('status','published')
    : {data:[],error:null}
  if (shopError) return { groups:[], error:true }
  const lines: CheckoutLine[] = cart.map((row: {id:string;product_id:string;variant_id:string|null;qty:number}) => {
    const product = products?.find((item: {id:string}) => item.id === row.product_id)
    const variant = row.variant_id ? variants?.find((item: {id:string;product_id:string}) => item.id === row.variant_id && item.product_id === row.product_id) : null
    const hasVariants = Boolean(variants?.some((item: {product_id:string}) => item.product_id === row.product_id))
    const shop = product && shops?.find((item: {id:string}) => item.id === product.shop_id)
    const price = prices?.find((item: {product_id:string;variant_id:string|null}) => item.product_id === row.product_id && (item.variant_id || null) === (row.variant_id || null))
    const unitPrice = Number(price?.price_mwk ?? variant?.price_mwk ?? product?.price_mwk ?? 0)
    const stock = Number(row.variant_id ? variant?.stock ?? 0 : product?.stock ?? 0)
    const quantity = Number(row.qty)
    const available = Boolean(product?.status === 'active' && shop && (row.variant_id ? variant : !hasVariants)
      && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= stock && Number.isSafeInteger(unitPrice) && unitPrice > 0)
    return {id:row.id,productId:row.product_id,variantId:row.variant_id,shopId:product?.shop_id || '',shopName:shop?.name || 'Unavailable shop',
      title:product?.title || 'Unavailable product',variantLabel:variant?.label || null,quantity,unitPrice,available}
  })
  return { groups:groupCheckoutLines(lines), error:false }
}
