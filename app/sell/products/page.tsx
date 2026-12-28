import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { SellerProductCard } from '@/components/SellerProductCard'
import { EmptyState } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function SellerProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/products')

  const { data: shop } = await supabase
    .from('shops')
    .select('id, low_stock_threshold')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase
      .from('products')
      .select('id, title, price_mwk, stock, unit, status, category_id')
      .eq('shop_id', shop.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
    supabase.from('categories').select('id, name').eq('shop_id', shop.id),
  ])

  const productIds = (products || []).map((p) => p.id)
  const { data: images } =
    productIds.length > 0
      ? await supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', productIds)
          .order('sort_order')
      : { data: [] }

  const catMap = new Map((categories || []).map((c) => [c.id, c.name]))
  const imgMap = new Map<string, string>()
  for (const img of images || []) {
    if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, img.url)
  }

  return (
    <Frame title="Products" backHref="/sell">
      {params.saved && <p className="notice success">Product saved.</p>}
      {params.deleted && <p className="notice success">Product deleted.</p>}

      <div className="row between wrap" style={{ marginBottom: 14 }}>
        <h1>Products ({products?.length || 0})</h1>
        <Link className="primary" href="/sell/products/new">
          + Add product
        </Link>
      </div>

      {products && products.length > 0 ? (
        <div className="form">
          {products.map((p) => (
            <SellerProductCard
              key={p.id}
              lowStockThreshold={shop.low_stock_threshold}
              product={{
                id: p.id,
                title: p.title,
                price_mwk: Number(p.price_mwk),
                stock: p.stock,
                unit: p.unit,
                status: p.status,
                categoryName: p.category_id ? catMap.get(p.category_id) ?? null : null,
                imageUrl: imgMap.get(p.id) ?? null,
              }}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No products yet"
          message="Add your first product with up to 5 photos so campus buyers can order."
          actionHref="/sell/products/new"
          actionLabel="Add product"
        />
      )}
    </Frame>
  )
}
