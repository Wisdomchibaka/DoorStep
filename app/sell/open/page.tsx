import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { ShopOpenWizard } from '@/components/ShopOpenWizard'
import { createClient } from '@/lib/supabase/server'

export default async function OpenShopPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/sell/open')

  const { data: existingShop } = await supabase
    .from('shops')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle()

  if (existingShop) redirect('/sell')

  const { data: campuses } = await supabase
    .from('campuses')
    .select('id, name, short_name')
    .eq('is_active', true)
    .order('sort_order')

  return (
    <Frame title="Open a Shop" backHref="/sell">
      <ShopOpenWizard
        userId={user.id}
        campuses={campuses || []}
        initialError={params.error || ''}
      />
    </Frame>
  )
}
