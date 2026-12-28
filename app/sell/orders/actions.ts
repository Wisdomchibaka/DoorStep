'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function advanceShopOrderAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/orders')

  const orderShopId = String(formData.get('order_shop_id') || '')
  const nextStatus = String(formData.get('next_status') || '')
  const service = createServiceClient()
  if (!service) redirect('/sell/orders?error=Server+configuration+missing')

  const { error } = await service.rpc('shop_advance_order_shop', {
    p_order_shop_id: orderShopId,
    p_owner_id: user.id,
    p_next_status: nextStatus,
  })

  if (error) redirect('/sell/orders?error=' + encodeURIComponent(error.message))
  revalidatePath('/sell/orders')
  revalidatePath('/sell')
  redirect('/sell/orders?updated=1')
}

export async function assignCourierAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/orders')

  const orderShopId = String(formData.get('order_shop_id') || '')
  const courierId = String(formData.get('courier_id') || '').trim() || null
  const service = createServiceClient()
  if (!service) redirect('/sell/orders?error=Server+configuration+missing')

  const { data: os } = await service
    .from('order_shops')
    .select('id, shops!inner(owner_id)')
    .eq('id', orderShopId)
    .maybeSingle()

  if (!os) redirect('/sell/orders?error=Order+not+found')

  await service
    .from('deliveries')
    .update({ courier_id: courierId })
    .eq('order_shop_id', orderShopId)

  if (courierId) {
    await service.from('notifications').insert({
      user_id: courierId,
      title: 'New delivery assigned',
      body: 'Open your Courier tab to view pickup and drop-off details.',
      link: '/courier',
    })
  }

  revalidatePath('/sell/orders')
  redirect('/sell/orders?updated=1')
}
