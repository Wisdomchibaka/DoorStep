import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { SubmitButton } from '@/components/SubmitButton'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { advanceShopOrderAction, assignCourierAction } from '@/app/sell/orders/actions'
import { sendOrderMessageAction } from '@/app/orders/actions'

export default async function SellerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; updated?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/orders')

  const { data: shop } = await supabase
    .from('shops')
    .select('id, name')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const { data: orderShops } = await supabase
    .from('order_shops')
    .select('id, order_id, status, items_subtotal_mwk, shop_net_mwk, created_at')
    .eq('shop_id', shop.id)
    .order('created_at', { ascending: false })
    .limit(40)

  const osIds = (orderShops || []).map((o) => o.id)
  const [{ data: items }, { data: messages }, { data: deliveries }] = await Promise.all([
    osIds.length > 0
      ? supabase
          .from('order_items')
          .select('id, order_shop_id, product_title_snapshot, qty, line_total_mwk')
          .in('order_shop_id', osIds)
      : Promise.resolve({ data: [] }),
    osIds.length > 0
      ? supabase
          .from('messages')
          .select('id, order_shop_id, sender_id, body, created_at')
          .in('order_shop_id', osIds)
          .order('created_at')
      : Promise.resolve({ data: [] }),
    osIds.length > 0
      ? supabase
          .from('deliveries')
          .select('id, order_shop_id, courier_id, status')
          .in('order_shop_id', osIds)
      : Promise.resolve({ data: [] }),
  ])

  const service = createServiceClient()
  const { data: couriers } = service
    ? await service
        .from('profiles')
        .select('id, full_name')
        .eq('courier_status', 'approved')
        .order('full_name')
    : { data: [] }

  return (
    <Frame title="Shop Orders" backHref="/sell">
      {sp.error && <p className="notice error">{sp.error}</p>}
      {sp.updated && <p className="notice success">Order updated.</p>}

      {orderShops && orderShops.length > 0 ? (
        <div className="form">
          {orderShops.map((os) => {
            const osItems = (items || []).filter((i) => i.order_shop_id === os.id)
            const delivery = (deliveries || []).find((d) => d.order_shop_id === os.id)
            const osMessages = (messages || []).filter((m) => m.order_shop_id === os.id)

            return (
              <div className="card form" key={os.id}>
                <div className="row between wrap">
                  <div>
                    <strong>Order #{os.order_id.slice(0, 8)}</strong>
                    <div className="muted" style={{ fontSize: '0.82rem' }}>
                      Your net: {money(os.shop_net_mwk)}
                    </div>
                  </div>
                  <Badge tone={os.status === 'completed' ? 'green' : 'blue'}>
                    {os.status.replaceAll('_', ' ')}
                  </Badge>
                </div>

                {osItems.map((item) => (
                  <div key={item.id} className="row between" style={{ fontSize: '0.9rem' }}>
                    <span>
                      {item.product_title_snapshot} × {item.qty}
                    </span>
                    <span>{money(item.line_total_mwk)}</span>
                  </div>
                ))}

                {os.status === 'paid' && (
                  <div className="row wrap">
                    <form action={advanceShopOrderAction}>
                      <input type="hidden" name="order_shop_id" value={os.id} />
                      <input type="hidden" name="next_status" value="accepted" />
                      <SubmitButton pendingLabel="Accepting…">Accept order</SubmitButton>
                    </form>
                    <form action={advanceShopOrderAction}>
                      <input type="hidden" name="order_shop_id" value={os.id} />
                      <input type="hidden" name="next_status" value="cancelled" />
                      <SubmitButton className="danger" pendingLabel="Cancelling…">
                        Decline
                      </SubmitButton>
                    </form>
                  </div>
                )}

                {os.status === 'accepted' && (
                  <form action={advanceShopOrderAction}>
                    <input type="hidden" name="order_shop_id" value={os.id} />
                    <input type="hidden" name="next_status" value="ready" />
                    <SubmitButton pendingLabel="Updating…">Mark ready for courier</SubmitButton>
                  </form>
                )}

                {os.status === 'ready' && delivery && (
                  <form action={assignCourierAction} className="row wrap">
                    <input type="hidden" name="order_shop_id" value={os.id} />
                    <select
                      name="courier_id"
                      defaultValue={delivery.courier_id || ''}
                      style={{ flex: 1, minWidth: 160 }}
                    >
                      <option value="">Open for any approved courier</option>
                      {(couriers || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                        </option>
                      ))}
                    </select>
                    <SubmitButton className="secondary" pendingLabel="Assigning…">
                      Hand to courier
                    </SubmitButton>
                  </form>
                )}

                {/* In-app chat */}
                <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: 10 }}>
                  <div style={{ display: 'grid', gap: 6, marginBottom: 8 }}>
                    {osMessages.map((m) => (
                      <div key={m.id} style={{ fontSize: '0.86rem' }}>
                        <strong>{m.sender_id === user.id ? 'You' : 'Buyer/Courier'}: </strong>
                        {m.body}
                      </div>
                    ))}
                  </div>
                  <form action={sendOrderMessageAction} className="row" style={{ gap: 8 }}>
                    <input type="hidden" name="order_shop_id" value={os.id} />
                    <input type="hidden" name="return_to" value="/sell/orders" />
                    <input name="body" placeholder="Message buyer or courier…" required style={{ flex: 1 }} />
                    <SubmitButton className="secondary" pendingLabel="…">
                      Send
                    </SubmitButton>
                  </form>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <EmptyState
          title="No orders yet"
          message="Share your shop or products to WhatsApp Status to get your first order."
          actionHref="/sell"
          actionLabel="Back to Dashboard"
        />
      )}
    </Frame>
  )
}
