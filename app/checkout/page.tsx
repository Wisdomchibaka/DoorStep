import Link from 'next/link'
import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { Empty, Heading } from '@/components/UI'
import { CheckoutSteps } from '@/components/CheckoutSteps'
import { currentUser } from '@/lib/data'
import { getCheckoutCart } from '@/lib/checkout'
import { checkoutFingerprint } from '@/lib/checkout-quote'

export default async function Checkout({ searchParams }: { searchParams:Promise<{shop?:string}> }) {
  const { shop } = await searchParams
  if (!shop || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(shop)) redirect('/cart')
  const { db, user } = await currentUser()
  if (!user) redirect('/auth?next='+encodeURIComponent('/checkout?shop='+shop))
  const cart = await getCheckoutCart(db,user.id)
  const group = cart.groups.find(item => item.shopId === shop)
  return <Frame full><div className="crumb"><Link href="/cart">Bag</Link> › Checkout</div><Heading title="Checkout"/>
    {cart.error ? <Empty>Could not load your bag. <Link className="small-link" href="/cart">Return to bag</Link></Empty> :
      !group || !group.canCheckout ? <Empty>This order is unavailable. <Link className="small-link" href="/cart">Review your bag</Link></Empty> :
        <CheckoutSteps shopId={shop} shopName={group.shopName} lines={group.lines} subtotal={group.subtotal} quote={checkoutFingerprint(group.lines)} checkoutKey={randomUUID()}/>}
  </Frame>
}
