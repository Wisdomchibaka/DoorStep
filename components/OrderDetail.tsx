import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/data'
import { Frame } from './Frame'
import { Heading, money } from './UI'
import { perform } from '@/app/actions'
import { displayShopName } from '@/lib/brand'
import { marketplaceEnabled } from '@/lib/marketplace/config'
import { MarketSaleDetail } from './MarketSaleDetail'

export async function OrderDetail({ id, error }: { id: string, error?: string }) {
  const { db, user } = await currentUser()
  if (!user) redirect('/auth')
  const { data: order } = await db.from('orders').select('*').eq('id',id).maybeSingle()
  if (!order) notFound()
  const [{ data: items },{ data: shipment },{ data: shop },{ data: privateShop },{ data: staff },{ data: profile }] = await Promise.all([
    db.from('order_items').select('*').eq('order_id',id),
    db.from('shipments').select('*').eq('order_id',id).maybeSingle(),
    db.from('shop_storefront').select('name').eq('id',order.shop_id).maybeSingle(),
    db.from('shop_owner_details').select('owner_id').eq('id',order.shop_id).maybeSingle(),
    db.from('shop_staff').select('user_id').eq('shop_id',order.shop_id).eq('user_id',user.id).maybeSingle(),
    db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle()
  ])
  const { data: events } = shipment ? await db.from('shipment_events').select('id,action,created_at').eq('shipment_id',shipment.id).order('created_at') : { data: [] }
  const signed = shipment ? await db.storage.from('receipts').createSignedUrl(shipment.receipt_path,60) : null
  const seller = privateShop?.owner_id === user.id || !!staff
  if (marketplaceEnabled()) {
    const { data: managed, error: marketError } = await db.from('market_sales').select('order_id').eq('order_id',id).maybeSingle()
    if (marketError) throw new Error('Could not load marketplace order details.')
    if (managed) return <MarketSaleDetail id={id} status={order.status} total={order.total_mwk ?? order.subtotal_mwk+order.delivery_fee_mwk} fee={order.delivery_fee_mwk}
      payment={order.payment_status} items={items || []} seller={seller} buyer={order.buyer_id === user.id} error={error}/>
  }
  const { data: linked } = order.order_kind === 'customer' && seller
    ? await db.from('orders').select('id,supplier_acceptance').eq('parent_order_id',id).eq('order_kind','supplier')
    : { data: [] }
  const { data: parent } = order.order_kind === 'supplier' && order.parent_order_id && order.buyer_id === user.id
    ? await db.from('orders').select('id').eq('id',order.parent_order_id).maybeSingle() : { data: null }
  const back = '/orders/'+id
  function Hidden({ action, target = id }: { action: string, target?: string }) {
    return <><input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={target}/>
      <input type="hidden" name="order" value={id}/><input type="hidden" name="returnTo" value={back}/></>
  }
  function Stage({ stage, label }: { stage: string, label: string }) {
    return <form action={perform}><Hidden action="advance"/><input type="hidden" name="stage" value={stage}/><button className="primary">{label}</button></form>
  }
  return <Frame><div className="crumb"><Link href="/orders">Orders</Link> › Order #{id.slice(0,8)}</div>
    <Heading title={(order.order_kind === 'supplier' ? 'Wholesale order #' : 'Order #')+id.slice(0,8)} sub={shop?.name ? displayShopName(shop.name) : undefined}/>{error && <p role="alert" className="notice">{error}</p>}
    <div className="card"><h2>Order timeline</h2><div className="timeline">
      {['ordered','packed','with_courier','arrived','received'].map(s => <span key={s} className={order.status === s ? 'current' : ''}>{s.replaceAll('_',' ')}</span>)}
    </div><p>Status: {order.status}</p></div>
    <section><h2>Items</h2><div className="card">{items?.map(i => <p key={i.id}>{i.product_title} × {i.qty} · {money(i.unit_price_mwk)}</p>)}
      <p>Delivery fee · {money(order.delivery_fee_mwk)}</p><b>Total · {money(order.total_mwk)}</b></div></section>
    {order.supplier_acceptance === 'pending' && <p className="notice">Awaiting supplier acceptance before this customer order can be packed.</p>}
    {order.supplier_acceptance === 'accepted' && order.order_kind !== 'supplier' && <p className="notice">The supplier has accepted the wholesale order.</p>}
    {!!linked?.length && <section className="card"><h2>Linked wholesale orders</h2>{linked.map(child =>
      <p key={child.id}><Link href={'/orders/'+child.id}>Wholesale order #{child.id.slice(0,8)} · {child.supplier_acceptance}</Link></p>)}</section>}
    {parent && <p><Link href={'/orders/'+parent.id}>Customer order #{parent.id.slice(0,8)} ›</Link></p>}
    {seller && order.order_kind === 'supplier' && order.supplier_acceptance === 'pending' &&
      <form action={perform} className="card form"><Hidden action="supplierDecision"/><h2>Respond to wholesale request</h2>
        <div className="row wrap"><button className="primary" name="decision" value="accept">Accept order</button>
          <button className="secondary" name="decision" value="reject">Reject order</button></div></form>}
    {seller && order.status === 'ordered' && order.supplier_acceptance !== 'pending' && <Stage stage="packed" label="Mark packed"/>}
    {seller && order.status === 'packed' && shipment?.status !== 'approved' && <section><h2>Courier receipt</h2>
      <form action={perform} className="card form"><Hidden action="shipment"/>
        <label>Courier name<input name="courier" required/></label><label>Tracking number<input name="tracking" required/></label>
        <label>Delivery fee (MWK)<input name="amount" type="number" min="0" required/></label>
        <label>Printed receipt photo (max 150 KB)<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required/></label>
        <button className="primary">Submit for checking</button>
      </form></section>}
    {shipment && <section><h2>Checker Verification</h2><div className="card form">
      <p>{shipment.courier_name} · {shipment.tracking_no}</p><p>Status: {shipment.status} · {money(shipment.receipt_amount_mwk)}</p>
      {signed?.data?.signedUrl && <a className="small-link" href={signed.data.signedUrl} target="_blank" rel="noreferrer">View receipt</a>}
      {shipment.status === 'pending' && (seller || order.buyer_id === user.id || profile?.is_admin) &&
        <form action={perform} className="form"><Hidden action="assign" target={shipment.id}/>
          <label>Checker account ID<input name="checker" required/></label><button className="secondary">Assign checker</button></form>}
      {shipment.status === 'pending' && order.status === 'packed' && (shipment.assigned_checker_id === user.id || profile?.is_admin) &&
        <form action={perform} className="form"><Hidden action="reviewShipment" target={shipment.id}/>
          <label>Verified fee (MWK)<input name="amount" type="number" min="0" defaultValue={shipment.receipt_amount_mwk} required/></label>
          <label>Notes<textarea name="notes"/></label><div className="row"><button className="primary" name="decision" value="approve">Approve</button>
            <button className="secondary" name="decision" value="reject">Reject</button></div></form>}
    </div></section>}
    {seller && order.status === 'with_courier' && <Stage stage="arrived" label="Mark arrived"/>}
    {order.buyer_id === user.id && order.status === 'arrived' && <Stage stage="received" label="Confirm receipt"/>}
    <section><h2>Audit trail</h2><div className="card">{events?.length ? events.map(e =>
      <p key={e.id}>{e.action} · {new Date(e.created_at).toLocaleString()}</p>) : <small>No shipment events yet.</small>}</div></section>
  </Frame>
}
