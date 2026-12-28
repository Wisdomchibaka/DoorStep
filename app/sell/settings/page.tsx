import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { ShopSettingsForm } from '@/components/ShopSettingsForm'
import { createClient } from '@/lib/supabase/server'

export default async function ShopSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/settings')

  const { data: shop } = await supabase
    .from('shops')
    .select('id, name, campus_id, tagline, story, logo_url, low_stock_threshold')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const [{ data: campuses }, { data: payoutRows }] = await Promise.all([
    supabase
      .from('campuses')
      .select('id, name, short_name')
      .eq('is_active', true)
      .order('sort_order'),
    supabase.rpc('get_my_shop_payout_details', { p_shop_id: shop.id }),
  ])

  const payout = payoutRows?.[0] || {
    payout_provider: 'Airtel Money',
    payout_number: '',
    payout_account_name: '',
  }

  return (
    <Frame title="Shop Settings" backHref="/sell">
      {params.saved && <p className="notice success">Shop settings saved.</p>}
      {params.error && <p className="notice error">{params.error}</p>}
      <ShopSettingsForm
        userId={user.id}
        campuses={campuses || []}
        shop={shop}
        payout={payout}
      />
    </Frame>
  )
}
