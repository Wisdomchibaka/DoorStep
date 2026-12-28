import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function SellerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <Frame title="Sell on DoorStep" backHref="/">
        <EmptyState
          title="Open your shop on DoorStep"
          message="Sign in with Google to open a shop, list products, and share them to WhatsApp Status."
          actionHref="/auth?next=/sell"
          actionLabel="Continue with Google"
        />
      </Frame>
    )
  }

  const { data: shop } = await supabase
    .from('shops')
    .select('id, name, slug, approval_status, rejection_reason, status, low_stock_threshold')
    .eq('owner_id', user.id)
    .maybeSingle()

  if (!shop) {
    redirect('/sell/open')
  }

  const [{ data: products }, { data: orderShops }] = await Promise.all([
    supabase
      .from('products')
      .select('id, stock, status')
      .eq('shop_id', shop.id)
      .is('deleted_at', null),
    supabase
      .from('order_shops')
      .select('id, status, shop_net_mwk')
      .eq('shop_id', shop.id),
  ])

  const newOrdersCount = (orderShops || []).filter((o) => o.status === 'paid').length
  const heldMwk = (orderShops || [])
    .filter((o) => ['paid', 'accepted', 'ready', 'picked_up', 'delivered'].includes(o.status))
    .reduce((sum, o) => sum + Number(o.shop_net_mwk || 0), 0)
  const releasedMwk = (orderShops || [])
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + Number(o.shop_net_mwk || 0), 0)
  const lowStockCount = (products || []).filter(
    (p) => p.status === 'active' && p.stock <= shop.low_stock_threshold
  ).length

  const approvalTone =
    shop.approval_status === 'approved'
      ? 'green'
      : shop.approval_status === 'rejected'
        ? 'red'
        : 'amber'

  return (
    <Frame title="Shop Dashboard" backHref="/">
      {params.created && (
        <p className="notice success">
          Shop submitted for approval. You can add products and categories while we review it.
        </p>
      )}
      {params.error && <p className="notice error">{params.error}</p>}

      <div className="card">
        <div className="row between wrap">
          <div>
            <h1>{shop.name}</h1>
            <small className="muted">/s/{shop.slug}</small>
          </div>
          <Badge tone={approvalTone}>
            {shop.approval_status === 'approved'
              ? 'Approved'
              : shop.approval_status === 'rejected'
                ? 'Rejected'
                : 'Pending approval'}
          </Badge>
        </div>
        {shop.approval_status === 'rejected' && shop.rejection_reason && (
          <p className="notice error" style={{ marginTop: 12 }}>
            Reason: {shop.rejection_reason}
          </p>
        )}
      </div>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 12,
        }}
      >
        <div className="card">
          <small className="muted">New orders</small>
          <h2 style={{ margin: '4px 0 0' }}>{newOrdersCount}</h2>
        </div>
        <div className="card">
          <small className="muted">Money held</small>
          <h2 style={{ margin: '4px 0 0' }}>{money(heldMwk)}</h2>
        </div>
        <div className="card">
          <small className="muted">Money released</small>
          <h2 style={{ margin: '4px 0 0' }}>{money(releasedMwk)}</h2>
        </div>
        <div className="card">
          <small className="muted">Low stock</small>
          <h2 style={{ margin: '4px 0 0' }}>{lowStockCount}</h2>
        </div>
      </section>

      <section className="form">
        <h2>Manage Shop</h2>
        <Link className="card row between" href="/sell/orders">
          <div>
            <strong>Orders ({newOrdersCount} new)</strong>
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              Accept orders, mark ready, and hand to courier
            </div>
          </div>
          <span>›</span>
        </Link>
        <Link className="card row between" href="/sell/products">
          <div>
            <strong>Products ({products?.length || 0})</strong>
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              Add, edit price in 2 taps, hide, or delete products
            </div>
          </div>
          <span>›</span>
        </Link>
        <Link className="card row between" href="/sell/categories">
          <div>
            <strong>Categories</strong>
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              Add many at once, rename, or remove categories
            </div>
          </div>
          <span>›</span>
        </Link>
        <Link className="card row between" href="/sell/settings">
          <div>
            <strong>Shop settings & payout</strong>
            <div className="muted" style={{ fontSize: '0.86rem' }}>
              Update name, location, logo, or payout number
            </div>
          </div>
          <span>›</span>
        </Link>
      </section>
    </Frame>
  )
}
