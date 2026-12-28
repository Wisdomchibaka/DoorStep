import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/data'
import { Frame } from './Frame'
import { Heading, money } from './UI'
import { perform } from '@/app/actions'
import { displayShopName } from '@/lib/brand'

export async function OrderDetail({ id, error }: { id: string, error?: string }) {
  const { db, user } = await currentUser()
  if (!user) redirect('/auth')
  const { data: order } = await db.from('orders').select('*').eq('id',id).maybeSingle()
  if (!order) notFound()
  const [{ data: items },{ data: shop },{ data: privateShop }] = await Promise.all([
    db.from('order_items').select('*').eq('order_id',id).order('id'),
    db.from('shop_storefront').select('name').eq('id',order.shop_id).maybeSingle(),
    db.from('shop_owner_details').select('owner_id').eq('id',order.shop_id).maybeSingle()
  ])
  const seller = privateShop?.owner_id === user.id
  const buyer = order.buyer_id === user.id
  const back = '/orders/'+id
  function Stage({ stage, label, secondary = false }: { stage: string, label: string, secondary?: boolean }) {
    return <form action={perform} className="order-stage-form">
      <input type="hidden" name="action" value="shopOrderStage"/>
      <input type="hidden" name="id" value={id}/>
      <input type="hidden" name="stage" value={stage}/>
      <input type="hidden" name="returnTo" value={back}/>
      <button className={secondary ? 'secondary' : 'primary'}>{label}</button>
    </form>
  }
  const stages = ['ordered','accepted','packing','ready','completed','cancelled']
  return <Frame>
    <div className="crumb"><Link href="/orders">Orders</Link> › Order #{id.slice(0,8)}</div>
    <Heading title={'Order #'+id.slice(0,8)} sub={shop?.name ? displayShopName(shop.name) : 'DoorStep order'}/>
    {error && <p role="alert" className="notice">{error}</p>}
    <section className="card">
      <h2>Order progress</h2>
      <div className="timeline">{stages.map(stage =>
        <span key={stage} className={order.status === stage ? 'current' : ''}>{stage}</span>
      )}</div>
      <p><strong>Status:</strong> {order.status}</p>
      <p><strong>Payment:</strong> Pay on collection · {order.payment_status}</p>
      <p><strong>Order placed:</strong> {new Date(order.created_at).toLocaleString('en-MW',{timeZone:'Africa/Blantyre'})}</p>
    </section>
    <section>
      <h2>Items ordered</h2>
      <div className="card">
        {items?.map(item => <p key={item.id}>{item.product_title} × {item.qty} · {money(item.unit_price_mwk)}</p>)}
        <p>Items subtotal · {money(order.subtotal_mwk)}</p>
        <p>Collection fee · {money(order.delivery_fee_mwk)}</p>
        <strong>Total · {money(order.total_mwk)}</strong>
      </div>
    </section>
    {seller && order.status === 'ordered' && <Stage stage="accepted" label="Accept order"/>}
    {seller && order.status === 'accepted' && <Stage stage="packing" label="Start preparing order"/>}
    {seller && order.status === 'packing' && <Stage stage="ready" label="Mark ready for collection"/>}
    {seller && order.status === 'ready' && <Stage stage="completed" label="Confirm handover"/>}
    {seller && ['ordered','accepted','packing'].includes(order.status) && <Stage stage="cancelled" label="Cancel order" secondary/>}
    {buyer && order.status === 'ready' && <p className="notice">Your order is ready. Contact the shop or visit its collection point.</p>}
    {buyer && order.status === 'completed' && <p className="notice">The shop has marked your order as handed over.</p>}
    {!seller && !buyer && <p role="alert" className="notice">You do not have permission to view this order.</p>}
  </Frame>
}
