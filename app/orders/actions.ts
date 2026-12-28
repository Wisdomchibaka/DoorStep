'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function confirmReceivedAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/orders')

  const orderId = String(formData.get('order_id') || '')
  const orderShopId = String(formData.get('order_shop_id') || '')
  const service = createServiceClient()
  if (!service) redirect(`/orders/${orderId}?error=Server+configuration+missing`)

  const { error } = await service.rpc('buyer_confirm_received', {
    p_order_shop_id: orderShopId,
    p_buyer_id: user.id,
  })

  if (error) redirect(`/orders/${orderId}?error=` + encodeURIComponent(error.message))
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/orders')
  redirect(`/orders/${orderId}?confirmed=1`)
}

export async function reportProblemAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/orders')

  const orderId = String(formData.get('order_id') || '')
  const orderShopId = String(formData.get('order_shop_id') || '')
  const reason = String(formData.get('reason') || '').trim()
  const details = String(formData.get('details') || '').trim().slice(0, 1500)

  if (!reason) redirect(`/orders/${orderId}?error=` + encodeURIComponent('Select a reason.'))

  const { error: dispError } = await supabase.from('disputes').insert({
    order_shop_id: orderShopId,
    buyer_id: user.id,
    reason,
    details,
  })

  if (dispError) {
    redirect(`/orders/${orderId}?error=` + encodeURIComponent(dispError.message))
  }

  const service = createServiceClient()
  if (service) {
    await service.from('order_shops').update({ status: 'disputed' }).eq('id', orderShopId)
  }

  revalidatePath(`/orders/${orderId}`)
  redirect(`/orders/${orderId}?disputed=1`)
}

export async function sendOrderMessageAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth')

  const orderShopId = String(formData.get('order_shop_id') || '')
  const returnTo = String(formData.get('return_to') || '/orders')
  const body = String(formData.get('body') || '').trim().slice(0, 2000)

  if (!body || !orderShopId) redirect(returnTo)

  await supabase.from('messages').insert({
    order_shop_id: orderShopId,
    sender_id: user.id,
    body,
  })

  revalidatePath(returnTo)
  redirect(returnTo)
}

export async function submitReviewAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth')

  const orderId = String(formData.get('order_id') || '')
  const orderShopId = String(formData.get('order_shop_id') || '')
  const productId = String(formData.get('product_id') || '')
  const shopId = String(formData.get('shop_id') || '')
  const rating = Math.max(1, Math.min(5, Math.round(Number(formData.get('rating') || 5))))
  const comment = String(formData.get('comment') || '').trim().slice(0, 1000)

  const { error } = await supabase.from('reviews').insert({
    order_shop_id: orderShopId,
    product_id: productId,
    shop_id: shopId,
    buyer_id: user.id,
    rating,
    comment,
  })

  if (error) {
    redirect(`/orders/${orderId}?error=` + encodeURIComponent('Could not save review.'))
  }

  revalidatePath(`/orders/${orderId}`)
  redirect(`/orders/${orderId}?reviewed=1`)
}
