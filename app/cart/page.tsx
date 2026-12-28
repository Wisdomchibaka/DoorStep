import { Frame } from '@/components/Frame'
import { CartView, type CartDisplayItem } from '@/components/CartView'
import { createClient } from '@/lib/supabase/server'

export default async function CartPage() {
  const supabase = await createClient()
  const [{ data: { user } }, { data: fees }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('fee_settings')
      .select('transaction_fee_mwk, delivery_fee_mwk')
      .eq('id', 1)
      .maybeSingle(),
  ])

  let initialItems: CartDisplayItem[] = []
  if (user) {
    const { data: cartRows } = await supabase
      .from('cart_items')
      .select('product_id, qty')
      .eq('user_id', user.id)

    const ids = (cartRows || []).map((r) => r.product_id)
    if (ids.length > 0) {
      const [{ data: products }, { data: images }] = await Promise.all([
        supabase
          .from('public_products')
          .select('id, shop_id, title, slug, price_mwk, available_stock')
          .in('id', ids),
        supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', ids)
          .order('sort_order'),
      ])
      const shopIds = Array.from(new Set((products || []).map((p) => p.shop_id)))
      const { data: shops } =
        shopIds.length > 0
          ? await supabase.from('public_shops').select('id, name, slug').in('id', shopIds)
          : { data: [] }

      const shopMap = new Map((shops || []).map((s) => [s.id, s]))
      const imgMap = new Map<string, string>()
      for (const img of images || []) {
        if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, img.url)
      }

      initialItems = (cartRows || [])
        .map((row) => {
          const p = (products || []).find((x) => x.id === row.product_id)
          if (!p) return null
          const s = shopMap.get(p.shop_id)
          return {
            productId: p.id,
            title: p.title,
            slug: p.slug,
            priceMwk: Number(p.price_mwk),
            availableStock: p.available_stock,
            qty: Math.min(row.qty, Math.max(1, p.available_stock)),
            imageUrl: imgMap.get(p.id) || null,
            shopId: p.shop_id,
            shopName: s?.name || 'Shop',
            shopSlug: s?.slug || '',
          }
        })
        .filter((x): x is CartDisplayItem => x !== null)
    }
  }

  return (
    <Frame title="Cart" backHref="/">
      <CartView
        authenticated={Boolean(user)}
        initialItems={initialItems}
        transactionFeeMwk={Number(fees?.transaction_fee_mwk ?? 500)}
        deliveryFeeMwk={Number(fees?.delivery_fee_mwk ?? 0)}
      />
    </Frame>
  )
}
