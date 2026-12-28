'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { randomUUID } from 'node:crypto'
import {
  getPayChanguMobileMoneyOperators,
  initiatePayChanguMobileMoneyPayout,
} from '@/lib/paychangu'
import { toSlug } from '@/lib/slug'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/admin')

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile?.is_admin) redirect('/')
  const service = createServiceClient()
  if (!service) redirect('/admin?error=SUPABASE_SERVICE_ROLE_KEY+is+missing')
  return { user, service }
}

export async function adminApproveShopAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const shopId = String(formData.get('shop_id') || '')
  const decision = formData.get('decision') === 'approved' ? 'approved' : 'rejected'
  const reason = String(formData.get('reason') || '').trim()

  const { data: shop } = await service
    .from('shops')
    .update({
      approval_status: decision,
      rejection_reason: decision === 'rejected' ? reason : '',
      published_at: decision === 'approved' ? new Date().toISOString() : null,
    })
    .eq('id', shopId)
    .select('owner_id, name')
    .single()

  if (shop) {
    await Promise.all([
      service.from('audit_log').insert({
        actor_id: user.id,
        action: `shop_${decision}`,
        entity_type: 'shop',
        entity_id: shopId,
        metadata: { reason },
      }),
      service.from('notifications').insert({
        user_id: shop.owner_id,
        title: decision === 'approved' ? 'Shop approved!' : 'Shop needs changes',
        body:
          decision === 'approved'
            ? `${shop.name} is now live on DoorStep.`
            : reason || 'Please review your shop details and resubmit.',
        link: '/sell',
      }),
    ])
  }

  revalidatePath('/admin')
  redirect('/admin?saved=1')
}

export async function adminApproveCourierAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const profileId = String(formData.get('profile_id') || '')
  const decision = formData.get('decision') === 'approved' ? 'approved' : 'rejected'

  await Promise.all([
    service.from('profiles').update({ courier_status: decision }).eq('id', profileId),
    service.from('audit_log').insert({
      actor_id: user.id,
      action: `courier_${decision}`,
      entity_type: 'profile',
      entity_id: profileId,
    }),
    service.from('notifications').insert({
      user_id: profileId,
      title: decision === 'approved' ? 'Courier approved!' : 'Courier application declined',
      body:
        decision === 'approved'
          ? 'You can now pick up and deliver DoorStep orders.'
          : 'Your courier application was not approved.',
      link: '/courier',
    }),
  ])

  revalidatePath('/admin')
  redirect('/admin?saved=1')
}

export async function adminResolveDisputeAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const disputeId = String(formData.get('dispute_id') || '')
  const resolution = String(formData.get('resolution') || '')
  const refundAmount = Math.round(Number(formData.get('refund_amount_mwk') || 0))
  const note = String(formData.get('note') || '').trim()

  const { error } = await service.rpc('admin_resolve_dispute', {
    p_dispute_id: disputeId,
    p_admin_id: user.id,
    p_resolution: resolution,
    p_refund_amount_mwk: refundAmount,
    p_note: note,
  })

  if (error) redirect('/admin?error=' + encodeURIComponent(error.message))
  revalidatePath('/admin')
  redirect('/admin?saved=1')
}

export async function adminUpdateFeesAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const txFee = Math.max(0, Math.round(Number(formData.get('transaction_fee_mwk') || 500)))
  const commPct = Math.max(0, Math.min(50, Number(formData.get('commission_pct') || 5)))
  const commBps = Math.round(commPct * 100)
  const delFee = Math.max(0, Math.round(Number(formData.get('delivery_fee_mwk') || 0)))

  await Promise.all([
    service
      .from('fee_settings')
      .update({
        transaction_fee_mwk: txFee,
        commission_bps: commBps,
        delivery_fee_mwk: delFee,
        updated_by: user.id,
      })
      .eq('id', 1),
    service.from('audit_log').insert({
      actor_id: user.id,
      action: 'fee_settings_updated',
      entity_type: 'fee_settings',
      metadata: { txFee, commBps, delFee },
    }),
  ])

  revalidatePath('/admin')
  revalidatePath('/cart')
  redirect('/admin?saved=1')
}

export async function adminAddCampusAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const name = String(formData.get('name') || '').trim()
  const shortName = String(formData.get('short_name') || '').trim()
  const city = String(formData.get('city') || '').trim()
  if (!name || !shortName || !city) redirect('/admin?error=Fill+all+campus+fields')

  const { data: campus, error } = await service
    .from('campuses')
    .insert({ name, short_name: shortName, slug: toSlug(shortName, 'campus'), city })
    .select('id')
    .single()

  if (error) redirect('/admin?error=' + encodeURIComponent(error.message))

  await service.from('audit_log').insert({
    actor_id: user.id,
    action: 'campus_added',
    entity_type: 'campus',
    entity_id: campus?.id,
    metadata: { name, shortName, city },
  })

  revalidatePath('/admin')
  revalidatePath('/')
  redirect('/admin?saved=1')
}

export async function adminAddPickupPointAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const campusId = String(formData.get('campus_id') || '')
  const name = String(formData.get('name') || '').trim()
  const description = String(formData.get('description') || '').trim()
  if (!campusId || !name) redirect('/admin?error=Select+campus+and+pickup+name')

  const { error } = await service
    .from('pickup_points')
    .insert({ campus_id: campusId, name, description })

  if (error) redirect('/admin?error=' + encodeURIComponent(error.message))

  await service.from('audit_log').insert({
    actor_id: user.id,
    action: 'pickup_point_added',
    entity_type: 'pickup_point',
    metadata: { campusId, name },
  })

  revalidatePath('/admin')
  redirect('/admin?saved=1')
}

export async function adminRunEscrowDeadlinesAction() {
  const { service } = await requireAdmin()
  await service.rpc('process_escrow_deadlines')
  revalidatePath('/admin')
  redirect('/admin?saved=1')
}

export async function adminApprovePayoutAction(formData: FormData) {
  const { user, service } = await requireAdmin()
  const shopId = String(formData.get('shop_id') || '')
  const idempotencyKey = String(formData.get('idempotency_key') || randomUUID())

  // Check idempotency
  const { data: existingPayout } = await service
    .from('payouts')
    .select('id')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle()

  if (existingPayout) redirect('/admin?saved=1')

  const [{ data: shop }, { data: eligibleOrders }] = await Promise.all([
    service
      .from('shops')
      .select('id, owner_id, name, payout_provider, payout_number')
      .eq('id', shopId)
      .single(),
    service
      .from('order_shops')
      .select('id, order_id, shop_net_mwk')
      .eq('shop_id', shopId)
      .eq('status', 'completed')
      .is('payout_id', null),
  ])

  if (!shop || !eligibleOrders || eligibleOrders.length === 0) {
    redirect('/admin?error=No+eligible+completed+orders+for+payout')
  }

  const totalAmount = eligibleOrders.reduce((sum, o) => sum + Number(o.shop_net_mwk), 0)
  if (totalAmount <= 0 || !shop.payout_number) {
    redirect('/admin?error=Invalid+payout+amount+or+missing+payout+number')
  }

  let providerRef = `MANUAL-${idempotencyKey.slice(0, 8)}`
  let payoutStatus: 'pending' | 'processing' | 'paid' | 'failed' = 'paid'
  let rawResponse: Record<string, unknown> = { mode: 'manual_or_test' }

  if (process.env.PAYCHANGU_SECRET_KEY?.trim()) {
    try {
      const operators = await getPayChanguMobileMoneyOperators()
      const matched = operators.find((op) =>
        op.name.toLowerCase().includes(shop.payout_provider.toLowerCase().split(' ')[0] || 'airtel')
      )
      if (matched) {
        const res = await initiatePayChanguMobileMoneyPayout({
          operatorRefId: matched.ref_id,
          mobile: shop.payout_number,
          amountMwk: totalAmount,
          chargeId: `DS-PAYOUT-${idempotencyKey.slice(0, 12)}`,
        })
        providerRef = res.providerRef
        payoutStatus = res.ok ? 'paid' : 'failed'
        rawResponse = res.raw
      }
    } catch (err) {
      redirect('/admin?error=' + encodeURIComponent(err instanceof Error ? err.message : 'Payout API failed'))
    }
  }

  const { data: payout, error: payoutErr } = await service
    .from('payouts')
    .insert({
      shop_id: shop.id,
      admin_id: user.id,
      amount_mwk: totalAmount,
      idempotency_key: idempotencyKey,
      payout_provider_snapshot: shop.payout_provider,
      payout_number_snapshot: shop.payout_number,
      status: payoutStatus,
      provider_ref: providerRef,
      raw_response: rawResponse,
      verified_at: payoutStatus === 'paid' ? new Date().toISOString() : null,
    })
    .select('id')
    .single()

  if (payoutErr || !payout) {
    redirect('/admin?error=' + encodeURIComponent(payoutErr?.message || 'Could not record payout'))
  }

  if (payoutStatus === 'paid') {
    const osIds = eligibleOrders.map((o) => o.id)
    await service.from('order_shops').update({ payout_id: payout.id }).in('id', osIds)

    await Promise.all([
      service.from('ledger_entries').insert({
        payout_id: payout.id,
        entry_type: 'payout',
        direction: 'debit',
        amount_mwk: totalAmount,
        note: `Payout to ${shop.name} (${shop.payout_provider})`,
      }),
      service.from('audit_log').insert({
        actor_id: user.id,
        action: 'payout_approved',
        entity_type: 'payout',
        entity_id: payout.id,
        metadata: { shop_id: shop.id, amount_mwk: totalAmount, provider_ref: providerRef },
      }),
      service.from('notifications').insert({
        user_id: shop.owner_id,
        title: 'Payout sent!',
        body: `MK${totalAmount.toLocaleString('en-US')} was sent to your ${shop.payout_provider} number.`,
        link: '/sell',
      }),
    ])
  }

  revalidatePath('/admin')
  redirect('/admin?saved=1')
}
