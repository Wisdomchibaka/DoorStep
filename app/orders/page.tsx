import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function OrdersPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <Frame title="Orders" backHref="/">
        <EmptyState
          title="Sign in to view your orders"
          message="Track deliveries, view your 6-digit handover code, and confirm receipt."
          actionHref="/auth?next=/orders"
          actionLabel="Continue with Google"
        />
      </Frame>
    )
  }

  const { data: orders } = await supabase
    .from('orders')
    .select('id, status, total_mwk, created_at')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(30)

  return (
    <Frame title="Orders" backHref="/">
      {orders && orders.length > 0 ? (
        <div className="form">
          {orders.map((o) => {
            const tone =
              o.status === 'completed'
                ? 'green'
                : o.status === 'cancelled' || o.status === 'refunded'
                  ? 'red'
                  : o.status === 'disputed'
                    ? 'amber'
                    : 'blue'
            return (
              <Link className="card row between" key={o.id} href={`/orders/${o.id}`}>
                <div>
                  <strong>Order #{o.id.slice(0, 8)}</strong>
                  <div className="muted" style={{ fontSize: '0.84rem' }}>
                    {new Date(o.created_at).toLocaleDateString()} · {money(o.total_mwk)}
                  </div>
                </div>
                <Badge tone={tone}>{o.status.replaceAll('_', ' ')}</Badge>
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="No orders yet"
          message="Add items from any shop to your cart and pay safely in escrow."
          actionHref="/"
          actionLabel="Browse shops"
        />
      )}
    </Frame>
  )
}
