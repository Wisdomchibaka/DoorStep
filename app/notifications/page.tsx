import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { NotificationsFeed } from '@/components/NotificationsFeed'
import { createClient } from '@/lib/supabase/server'

export default async function NotificationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/notifications')

  const { data } = await supabase
    .from('notifications')
    .select('id, title, body, link, read_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(40)

  return (
    <Frame title="Notifications" backHref="/me">
      <NotificationsFeed userId={user.id} initial={data || []} />
    </Frame>
  )
}
