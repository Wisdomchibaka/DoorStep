import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { ProductForm } from '@/components/ProductForm'
import { createClient } from '@/lib/supabase/server'

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/products/new')

  const { data: shop } = await supabase
    .from('shops')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name')
    .eq('shop_id', shop.id)
    .order('sort_order')

  return (
    <Frame title="Add Product" backHref="/sell/products">
      {params.error && <p className="notice error">{params.error}</p>}
      <ProductForm userId={user.id} categories={categories || []} />
    </Frame>
  )
}
