'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function applyCourierAction() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/courier')

  const service = createServiceClient()
  if (!service) redirect('/courier?error=Server+configuration+missing')

  await service
    .from('profiles')
    .update({ courier_status: 'pending' })
    .eq('id', user.id)
    .eq('courier_status', 'none')

  revalidatePath('/courier')
  redirect('/courier')
}

export async function courierPickupAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/courier')

  const deliveryId = String(formData.get('delivery_id') || '')
  const service = createServiceClient()
  if (!service) redirect('/courier?error=Server+configuration+missing')

  const { error } = await service.rpc('courier_pickup_delivery', {
    p_delivery_id: deliveryId,
    p_courier_id: user.id,
  })

  if (error) redirect('/courier?error=' + encodeURIComponent(error.message))
  revalidatePath('/courier')
  redirect('/courier?updated=1')
}

export async function courierDeliverAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/courier')

  const deliveryId = String(formData.get('delivery_id') || '')
  const code = String(formData.get('delivery_code') || '').trim()
  const service = createServiceClient()
  if (!service) redirect('/courier?error=Server+configuration+missing')

  const { error } = await service.rpc('courier_complete_delivery', {
    p_delivery_id: deliveryId,
    p_courier_id: user.id,
    p_code: code,
  })

  if (error) redirect('/courier?error=' + encodeURIComponent(error.message))
  revalidatePath('/courier')
  redirect('/courier?delivered=1')
}
