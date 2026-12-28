import { notFound, redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { SubmitButton } from '@/components/SubmitButton'
import { Badge, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'
import {
  confirmReceivedAction,
  reportProblemAction,
  sendOrderMessageAction,
  submitReviewAction,
} from '@/app/orders/actions'

const TIMELINE = ['pending_payment', 'paid', 'accepted', 'ready', 'picked_up', 'delivered', 'completed']

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; confirmed?: string; disputed?: string; reviewed?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect(`/auth?next=/orders/${id}`)

  const { data: order } = await supabase
    .from('orders')
    .select('*')
    .eq('id', id)
    .eq('buyer_id', user.id)
    .maybeSingle()

  if (!order) notFound()

  const [{ data: orderShops }, { data: items }] = await Promise.all([
    supabase
      .from('order_shops')
      .select('id, shop_id, status, items_subtotal_mwk, auto_release_at')
      .eq('order_id', order.id),
    supabase
      .from('order_items')
      .select('id, order_shop_id, product_id, product_title_snapshot, qty, unit_price_mwk, line_total_mwk')
      .eq('order_id', order.id),
  ])

  const shopIds = (orderShops || []).map((os) => os.shop_id)
  const osIds = (orderShops || []).map((os) => os.id)

  const [{ data: shops }, { data: messages }, deliveryCodes] = await Promise.all([
    shopIds.length > 0
      ? supabase.from('public_shops').select('id, name, slug').in('id', shopIds)
      : Promise.resolve({ data: [] }),
    osIds.length > 0
      ? supabase
          .from('messages')
          .select('id, order_shop_id, sender_id, body, created_at')
          .in('order_shop_id', osIds)
          .order('created_at')
      : Promise.resolve({ data: [] }),
    Promise.all(
      osIds.map(async (osId) => {
        const { data } = await supabase.rpc('get_my_delivery_code', { p_order_shop_id: osId })
        return [osId, data as string | null] as const
      })
    ),
  ])

  const shopMap = new Map((shops || []).map((s) => [s.id, s]))
  const codeMap = new Map(deliveryCodes)

  return (
    <Frame title={`Order #${order.id.slice(0, 8)}`} backHref="/orders">
      {sp.error && <p className="notice error">{sp.error}</p>}
      {sp.confirmed && <p className="notice success">Delivery confirmed. Payment released to shop.</p>}
      {sp.disputed && <p className="notice error">Dispute opened. Escrow payment is frozen until admin decides.</p>}
      {sp.reviewed && <p className="notice success">Thank you for your review!</p>}

      <div className="card form" style={{ gap: 10 }}>
        <div className="row between">
          <strong>Status</strong>
          <Badge tone={order.status === 'completed' ? 'green' : 'blue'}>
            {order.status.replaceAll('_', ' ')}
          </Badge>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {TIMELINE.map((step) => (
            <span
              key={step}
              style={{
                padding: '5px 8px',
                borderRadius: 7,
                fontSize: '0.74rem',
                fontWeight: 700,
                textTransform: 'capitalize',
                background: order.status === step ? 'var(--ds-primary-badge-bg)' : 'var(--ds-surface-muted)',
                color: order.status === step ? 'var(--ds-primary-deep)' : 'var(--ds-muted)',
              }}
            >
              {step.replaceAll('_', ' ')}
            </span>
          ))}
        </div>
        <div className="muted" style={{ fontSize: '0.86rem' }}>
          Items {money(order.items_subtotal_mwk)} + Fee {money(order.transaction_fee_mwk)} + Delivery{' '}
          {money(order.delivery_fee_mwk)} = <strong>{money(order.total_mwk)}</strong>
        </div>
      </div>

      {(orderShops || []).map((os) => {
        const shop = shopMap.get(os.shop_id)
        const osItems = (items || []).filter((i) => i.order_shop_id === os.id)
        const code = codeMap.get(os.id)
        const osMessages = (messages || []).filter((m) => m.order_shop_id === os.id)

        return (
          <section className="card form" key={os.id} style={{ gap: 14 }}>
            <div className="row between">
              <strong>{shop?.name || 'Shop'}</strong>
              <Badge tone={os.status === 'completed' ? 'green' : os.status === 'disputed' ? 'amber' : 'teal'}>
                {os.status.replaceAll('_', ' ')}
              </Badge>
            </div>

            {osItems.map((item) => (
              <div key={item.id} className="row between" style={{ fontSize: '0.92rem' }}>
                <span>
                  {item.product_title_snapshot} × {item.qty}
                </span>
                <strong>{money(item.line_total_mwk)}</strong>
              </div>
            ))}

            {code && ['ready', 'picked_up'].includes(os.status) && (
              <div className="notice success">
                <strong>Your 6-digit delivery code: {code}</strong>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  Check your item first, then give this code to the courier at handover.
                </div>
              </div>
            )}

            {os.status === 'delivered' && (
              <div className="form" style={{ gap: 10 }}>
                <form action={confirmReceivedAction}>
                  <input type="hidden" name="order_id" value={order.id} />
                  <input type="hidden" name="order_shop_id" value={os.id} />
                  <SubmitButton pendingLabel="Confirming…">
                    Confirm received (release payment)
                  </SubmitButton>
                </form>

                <details>
                  <summary style={{ cursor: 'pointer', color: 'var(--ds-danger-ink)', fontWeight: 700 }}>
                    Report a problem
                  </summary>
                  <form action={reportProblemAction} className="form" style={{ marginTop: 10 }}>
                    <input type="hidden" name="order_id" value={order.id} />
                    <input type="hidden" name="order_shop_id" value={os.id} />
                    <label>
                      Reason
                      <select name="reason" required>
                        <option value="Wrong item">Wrong item</option>
                        <option value="Damaged or faulty">Damaged or faulty</option>
                        <option value="Missing item">Missing item</option>
                        <option value="Not as described">Not as described</option>
                      </select>
                    </label>
                    <label>
                      Details
                      <textarea name="details" placeholder="Explain what went wrong" required />
                    </label>
                    <SubmitButton className="danger" pendingLabel="Submitting…">
                      Open dispute & freeze escrow
                    </SubmitButton>
                  </form>
                </details>
              </div>
            )}

            {os.status === 'completed' &&
              osItems.map((item) =>
                item.product_id ? (
                  <details key={'rev-' + item.id}>
                    <summary style={{ cursor: 'pointer', color: 'var(--ds-primary-dark)', fontWeight: 700 }}>
                      Review {item.product_title_snapshot}
                    </summary>
                    <form action={submitReviewAction} className="form" style={{ marginTop: 8 }}>
                      <input type="hidden" name="order_id" value={order.id} />
                      <input type="hidden" name="order_shop_id" value={os.id} />
                      <input type="hidden" name="product_id" value={item.product_id} />
                      <input type="hidden" name="shop_id" value={os.shop_id} />
                      <label>
                        Rating
                        <select name="rating" defaultValue="5">
                          <option value="5">5 ★ — Excellent</option>
                          <option value="4">4 ★ — Good</option>
                          <option value="3">3 ★ — Okay</option>
                          <option value="2">2 ★ — Poor</option>
                          <option value="1">1 ★ — Bad</option>
                        </select>
                      </label>
                      <label>
                        Comment
                        <textarea name="comment" placeholder="How was the item?" />
                      </label>
                      <SubmitButton className="secondary" pendingLabel="Posting…">
                        Post review
                      </SubmitButton>
                    </form>
                  </details>
                ) : null
              )}

            {/* In-app Chat (no phone numbers exposed) */}
            <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: 10 }}>
              <strong style={{ fontSize: '0.88rem' }}>In-app chat</strong>
              <div style={{ display: 'grid', gap: 6, margin: '8px 0' }}>
                {osMessages.length === 0 ? (
                  <small className="muted">No messages yet. Ask about pickup or delivery here.</small>
                ) : (
                  osMessages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 10,
                        background:
                          m.sender_id === user.id
                            ? 'var(--ds-primary-tint)'
                            : 'var(--ds-surface-muted)',
                        fontSize: '0.88rem',
                      }}
                    >
                      <strong>{m.sender_id === user.id ? 'You' : 'Shop / Courier'}: </strong>
                      {m.body}
                    </div>
                  ))
                )}
              </div>
              <form action={sendOrderMessageAction} className="row" style={{ gap: 8 }}>
                <input type="hidden" name="order_shop_id" value={os.id} />
                <input type="hidden" name="return_to" value={`/orders/${order.id}`} />
                <input name="body" placeholder="Message shop or courier…" required style={{ flex: 1 }} />
                <SubmitButton className="secondary" pendingLabel="…">
                  Send
                </SubmitButton>
              </form>
            </div>
          </section>
        )
      })}
    </Frame>
  )
}
