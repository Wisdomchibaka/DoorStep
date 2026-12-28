import { redirect } from 'next/navigation'
import { randomUUID } from 'node:crypto'
import { Frame } from '@/components/Frame'
import { SubmitButton } from '@/components/SubmitButton'
import { Badge, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import {
  adminAddCampusAction,
  adminAddPickupPointAction,
  adminApproveCourierAction,
  adminApprovePayoutAction,
  adminApproveShopAction,
  adminResolveDisputeAction,
  adminRunEscrowDeadlinesAction,
  adminUpdateFeesAction,
} from '@/app/admin/actions'

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/admin')

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile?.is_admin) redirect('/')

  const service = createServiceClient()
  if (!service) {
    return (
      <Frame title="Admin" backHref="/me">
        <p className="notice error">
          Add <code>SUPABASE_SERVICE_ROLE_KEY</code> to your server environment variables to enable
          Admin actions.
        </p>
      </Frame>
    )
  }

  const [
    { data: pendingShops },
    { data: pendingCouriers },
    { data: openDisputes },
    { data: unpaidOrderShops },
    { data: feeSettings },
    { data: campuses },
    { data: auditLogs },
  ] = await Promise.all([
    service
      .from('shops')
      .select('id, name, slug, payout_provider, created_at')
      .eq('approval_status', 'pending')
      .order('created_at'),
    service
      .from('profiles')
      .select('id, full_name, phone')
      .eq('courier_status', 'pending'),
    service
      .from('disputes')
      .select('id, order_shop_id, reason, details, created_at')
      .eq('status', 'open')
      .order('created_at'),
    service
      .from('order_shops')
      .select('id, shop_id, shop_net_mwk, shops(name, payout_provider, payout_number)')
      .eq('status', 'completed')
      .is('payout_id', null),
    service.from('fee_settings').select('*').eq('id', 1).single(),
    service.from('campuses').select('id, name, short_name, city').order('sort_order'),
    service
      .from('audit_log')
      .select('id, action, entity_type, created_at')
      .order('created_at', { ascending: false })
      .limit(15),
  ])

  // Group unpaid completed order_shops by shop
  const payoutByShop = new Map<
    string,
    { shopName: string; provider: string; number: string; total: number; count: number }
  >()
  for (const row of unpaidOrderShops || []) {
    const shopInfo = row.shops as unknown as {
      name: string
      payout_provider: string
      payout_number: string
    } | null
    const existing = payoutByShop.get(row.shop_id) || {
      shopName: shopInfo?.name || 'Shop',
      provider: shopInfo?.payout_provider || '',
      number: shopInfo?.payout_number || '',
      total: 0,
      count: 0,
    }
    existing.total += Number(row.shop_net_mwk || 0)
    existing.count += 1
    payoutByShop.set(row.shop_id, existing)
  }

  return (
    <Frame title="Admin Console" backHref="/me">
      {sp.saved && <p className="notice success">Saved.</p>}
      {sp.error && <p className="notice error">{sp.error}</p>}

      <div className="card row between wrap">
        <div>
          <strong>Escrow Automation</strong>
          <div className="muted" style={{ fontSize: '0.84rem' }}>
            Auto-release delivered orders &gt;24h and cancel unaccepted orders &gt;24h.
          </div>
        </div>
        <form action={adminRunEscrowDeadlinesAction}>
          <SubmitButton className="secondary" pendingLabel="Running…">
            Run deadlines now
          </SubmitButton>
        </form>
      </div>

      {/* Shop Approvals */}
      <section className="form">
        <h2>Pending Shops ({pendingShops?.length || 0})</h2>
        {(pendingShops || []).map((s) => (
          <div className="card form" key={s.id}>
            <div className="row between">
              <strong>{s.name}</strong>
              <Badge tone="amber">/s/{s.slug}</Badge>
            </div>
            <div className="row wrap">
              <form action={adminApproveShopAction}>
                <input type="hidden" name="shop_id" value={s.id} />
                <input type="hidden" name="decision" value="approved" />
                <SubmitButton pendingLabel="Approving…">Approve shop</SubmitButton>
              </form>
              <form action={adminApproveShopAction} className="row" style={{ gap: 6 }}>
                <input type="hidden" name="shop_id" value={s.id} />
                <input type="hidden" name="decision" value="rejected" />
                <input name="reason" placeholder="Rejection reason" style={{ width: 160 }} />
                <SubmitButton className="danger" pendingLabel="…">
                  Reject
                </SubmitButton>
              </form>
            </div>
          </div>
        ))}
      </section>

      {/* Courier Approvals */}
      <section className="form">
        <h2>Pending Couriers ({pendingCouriers?.length || 0})</h2>
        {(pendingCouriers || []).map((c) => (
          <div className="card row between wrap" key={c.id}>
            <div>
              <strong>{c.full_name}</strong>
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                {c.phone || 'No phone'}
              </div>
            </div>
            <div className="row">
              <form action={adminApproveCourierAction}>
                <input type="hidden" name="profile_id" value={c.id} />
                <input type="hidden" name="decision" value="approved" />
                <SubmitButton pendingLabel="…">Approve</SubmitButton>
              </form>
              <form action={adminApproveCourierAction}>
                <input type="hidden" name="profile_id" value={c.id} />
                <input type="hidden" name="decision" value="rejected" />
                <SubmitButton className="danger" pendingLabel="…">
                  Reject
                </SubmitButton>
              </form>
            </div>
          </div>
        ))}
      </section>

      {/* Payouts */}
      <section className="form">
        <h2>Pending Shop Payouts ({payoutByShop.size})</h2>
        {Array.from(payoutByShop.entries()).map(([shopId, p]) => (
          <div className="card row between wrap" key={shopId}>
            <div>
              <strong>{p.shopName}</strong>
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                {p.count} completed orders · {p.provider} {p.number}
              </div>
              <strong style={{ color: 'var(--ds-primary-text)' }}>{money(p.total)}</strong>
            </div>
            <form action={adminApprovePayoutAction}>
              <input type="hidden" name="shop_id" value={shopId} />
              <input type="hidden" name="idempotency_key" value={randomUUID()} />
              <SubmitButton pendingLabel="Paying…">Approve & Pay</SubmitButton>
            </form>
          </div>
        ))}
      </section>

      {/* Disputes */}
      <section className="form">
        <h2>Open Disputes ({openDisputes?.length || 0})</h2>
        {(openDisputes || []).map((d) => (
          <form action={adminResolveDisputeAction} className="card form" key={d.id}>
            <input type="hidden" name="dispute_id" value={d.id} />
            <strong>{d.reason}</strong>
            <p className="muted" style={{ margin: 0 }}>
              {d.details}
            </p>
            <div className="row wrap">
              <select name="resolution" defaultValue="resolved_release" style={{ flex: 1 }}>
                <option value="resolved_release">Release full payment to shop</option>
                <option value="resolved_full_refund">Full refund to buyer</option>
                <option value="resolved_part_refund">Partial refund to buyer</option>
              </select>
              <input
                name="refund_amount_mwk"
                type="number"
                min={0}
                defaultValue={0}
                placeholder="Partial refund MK"
                style={{ width: 140 }}
              />
            </div>
            <input name="note" placeholder="Resolution note" />
            <SubmitButton pendingLabel="Resolving…">Resolve dispute</SubmitButton>
          </form>
        ))}
      </section>

      {/* Fee Settings */}
      {feeSettings && (
        <section className="form">
          <h2>Fee Settings</h2>
          <form action={adminUpdateFeesAction} className="card form">
            <label>
              Transaction fee per checkout (MK)
              <input
                name="transaction_fee_mwk"
                type="number"
                min={0}
                defaultValue={feeSettings.transaction_fee_mwk}
              />
            </label>
            <label>
              Commission (%)
              <input
                name="commission_pct"
                type="number"
                min={0}
                max={50}
                step={0.5}
                defaultValue={feeSettings.commission_bps / 100}
              />
            </label>
            <label>
              Delivery fee (MK)
              <input
                name="delivery_fee_mwk"
                type="number"
                min={0}
                defaultValue={feeSettings.delivery_fee_mwk}
              />
            </label>
            <SubmitButton pendingLabel="Saving…">Save fees</SubmitButton>
          </form>
        </section>
      )}

      {/* Locations & Pickup Points */}
      <section className="form">
        <h2>Locations & Pickup Points</h2>
        <form action={adminAddCampusAction} className="card form">
          <h3>Add Location / Area</h3>
          <input name="name" placeholder="Full location or campus name" required />
          <div className="row">
            <input name="short_name" placeholder="Short (e.g. UNIMA, Area 47)" required />
            <input name="city" placeholder="City" required />
          </div>
          <SubmitButton className="secondary" pendingLabel="Adding…">
            Add location
          </SubmitButton>
        </form>

        <form action={adminAddPickupPointAction} className="card form">
          <h3>Add Pickup Point</h3>
          <select name="campus_id" required>
            {(campuses || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.short_name} · {c.name}
              </option>
            ))}
          </select>
          <input name="name" placeholder="Pickup point name (e.g. Main Gate)" required />
          <input name="description" placeholder="Short description" />
          <SubmitButton className="secondary" pendingLabel="Adding…">
            Add pickup point
          </SubmitButton>
        </form>
      </section>

      {/* Audit Log */}
      <section className="form">
        <h2>Recent Audit Log</h2>
        <div className="card form" style={{ gap: 8 }}>
          {(auditLogs || []).map((a) => (
            <div key={a.id} className="row between" style={{ fontSize: '0.84rem' }}>
              <strong>{a.action}</strong>
              <span className="muted">{new Date(a.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </section>
    </Frame>
  )
}
