'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCheckoutCart } from '@/lib/checkout'
import { checkoutFingerprint } from '@/lib/checkout-quote'

const uuid = (value:string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
export type CheckoutResult = { error:string }

export async function placeCheckoutOrder(_previous: CheckoutResult, form: FormData): Promise<CheckoutResult> {
  const shop = String(form.get('shop') || ''), key = String(form.get('key') || '')
  const address = String(form.get('address') || '').trim(), quote = String(form.get('quote') || '')
  if (!uuid(shop) || !uuid(key) || address.length < 3 || address.length > 500 || quote.length > 200000)
    return {error:'Check your delivery address and try again.'}
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return {error:'Your session has ended. Sign in again to continue.'}
  const previousOrder = () => db.from('orders').select('id,shop_id').eq('buyer_id',user.id).eq('checkout_key',key).maybeSingle()
  const { data: existing, error: existingError } = await previousOrder()
  if (existingError) return {error:'Could not check the order. Please try again.'}
  if (existing && existing.shop_id !== shop) return {error:'This checkout has already been used.'}
  let orderId = existing?.id as string | undefined
  if (!orderId) {
    const cart = await getCheckoutCart(db,user.id)
    const group = cart.groups.find(item => item.shopId === shop)
    if (cart.error) return {error:'Could not refresh your bag. Please try again.'}
    if (!group || !group.canCheckout || checkoutFingerprint(group.lines) !== quote) {
      const { data: completed } = await previousOrder()
      if (completed?.shop_id === shop) orderId = completed.id
      else return {error:'Your bag, prices or stock changed. Return to your bag and review the order again.'}
    } else {
      const { data, error } = await db.rpc('place_order',{p_shop:shop,p_address:{address},p_method:'pay_on_delivery',p_key:key})
      if (error || !data) return {error:'The order could not be placed. Check your bag and try again.'}
      orderId = String(data)
    }
  }
  revalidatePath('/', 'layout')
  redirect('/orders/'+orderId)
}
