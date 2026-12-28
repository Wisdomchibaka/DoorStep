import { notFound, redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { ProductForm } from '@/components/ProductForm'
import { createClient } from '@/lib/supabase/server'

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/auth?next=/sell/products/${id}`)

  const { data: shop } = await supabase
    .from('shops')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const [{ data: product }, { data: categories }, { data: images }] = await Promise.all([
    supabase
      .from('products')
      .select('id, title, category_id, price_mwk, stock, unit, description, status')
      .eq('id', id)
      .eq('shop_id', shop.id)
      .is('deleted_at', null)
      .maybeSingle(),
    supabase
      .from('categories')
      .select('id, name')
      .eq('shop_id', shop.id)
      .order('sort_order'),
    supabase
      .from('product_images')
      .select('url, sort_order')
      .eq('product_id', id)
      .order('sort_order'),
  ])

  if (!product) notFound()

  return (
    <Frame title="Edit Product" backHref="/sell/products">
      {sp.error && <p className="notice error">{sp.error}</p>}
      <ProductForm
        userId={user.id}
        categories={categories || []}
        initial={{
          id: product.id,
          title: product.title,
          category_id: product.category_id,
          price_mwk: Number(product.price_mwk),
          stock: product.stock,
          unit: product.unit,
          description: product.description,
          status: product.status,
          images: (images || []).map((i) => i.url),
        }}
      />
    </Frame>
  )
}
