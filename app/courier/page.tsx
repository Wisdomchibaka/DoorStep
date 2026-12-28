import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { SubmitButton } from '@/components/SubmitButton'
import { Badge, EmptyState } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'
import { applyCourierAction, courierDeliverAction, courierPickupAction } from '@/app/courier/actions'

export default async function CourierPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; updated?: string; delivered?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/courier')

  const { data: profile } = await supabase
    .from('profiles')
    .select('courier_status')
    .eq('id', user.id)
    .maybeSingle()

  if (profile?.courier_status !== 'approved') {
    return (
      <Frame title="Courier" backHref="/me">
        <div className="card form">
          <h1>DoorStep Courier</h1>
          {profile?.courier_status === 'pending' ? (
            <p className="notice">Your courier application is pending admin approval.</p>
          ) : profile?.courier_status === 'rejected' ? (
            <p className="notice error">Your courier application was not approved.</p>
          ) : (
            <>
              <p className="muted">
                Apply to deliver DoorStep orders. Once approved by admin, your assigned pickups will
                appear here.
              </p>
              <form action={applyCourierAction}>
                <SubmitButton pendingLabel="Applying…">Apply to be a courier</SubmitButton>
              </form>
            </>
          )}
        </div>
      </Frame>
    )
  }

  const { data: deliveries } = await supabase
    .from('deliveries')
    .select('id, order_shop_id, pickup_point_id, dropoff_note, status, created_at')
    .eq('courier_id', user.id)
    .order('created_at', { ascending: false })

  const pickupIds = Array.from(
    new Set((deliveries || []).map((d) => d.pickup_point_id).filter(Boolean))
  ) as string[]

  const { data: pickupPoints } =
    pickupIds.length > 0
      ? await supabase.from('pickup_points').select('id, name').in('id', pickupIds)
      : { data: [] }

  const pickupMap = new Map((pickupPoints || []).map((p) => [p.id, p.name]))

  return (
    <Frame title="Courier Deliveries" backHref="/me">
      {sp.error && <p className="notice error">{sp.error}</p>}
      {sp.updated && <p className="notice success">Delivery marked picked up.</p>}
      {sp.delivered && <p className="notice success">Handover verified with buyer code!</p>}

      {deliveries && deliveries.length > 0 ? (
        <div className="form">
          {deliveries.map((d) => (
            <div className="card form" key={d.id}>
              <div className="row between">
                <strong>Delivery #{d.id.slice(0, 8)}</strong>
                <Badge tone={d.status === 'delivered' ? 'green' : 'blue'}>{d.status}</Badge>
              </div>
              <div className="muted" style={{ fontSize: '0.88rem' }}>
                Drop-off: {d.pickup_point_id ? pickupMap.get(d.pickup_point_id) : 'Pickup point'}
                {d.dropoff_note ? ` · ${d.dropoff_note}` : ''}
              </div>

              {d.status === 'assigned' && (
                <form action={courierPickupAction}>
                  <input type="hidden" name="delivery_id" value={d.id} />
                  <SubmitButton pendingLabel="Updating…">Mark picked up</SubmitButton>
                </form>
              )}

              {d.status === 'picked_up' && (
                <form action={courierDeliverAction} className="row wrap">
                  <input type="hidden" name="delivery_id" value={d.id} />
                  <input
                    name="delivery_code"
                    placeholder="6-digit buyer code"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    style={{ flex: 1, minWidth: 160 }}
                  />
                  <SubmitButton pendingLabel="Verifying…">Complete handover</SubmitButton>
                </form>
              )}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No assigned deliveries"
          message="Assigned pickups from shops will appear here."
        />
      )}
    </Frame>
  )
}
