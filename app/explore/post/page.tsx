import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { QuickPostForm } from '@/components/QuickPostForm'
import { createClient } from '@/lib/supabase/server'

export default async function QuickPostPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/explore/post')

  const [{ data: shop }, { data: profile }, { data: locations }] = await Promise.all([
    supabase.from('shops').select('id').eq('owner_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    supabase
      .from('campuses')
      .select('id, name, short_name')
      .eq('is_active', true)
      .order('sort_order'),
  ])

  if (shop) {
    redirect('/sell/products/new')
  }

  return (
    <Frame title="Post Item" backHref="/explore">
      {sp.error && <p className="notice error">{sp.error}</p>}
      <QuickPostForm
        userId={user.id}
        locations={locations || []}
        defaultName={profile?.full_name || ''}
      />
    </Frame>
  )
}
