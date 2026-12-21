import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyPayChanguSignature, verifyPayChanguTransaction } from '@/lib/marketplace/paychangu'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const signature = request.headers.get('signature') || request.headers.get('x-signature')
  if (!verifyPayChanguSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 })
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const data = (payload.data as Record<string, unknown> | undefined) ?? payload
  const txRef = String(data?.tx_ref ?? '')
  if (!UUID_RE.test(txRef)) {
    return NextResponse.json({ received: true, ignored: true })
  }

  const service = createServiceClient()
  if (!service) {
    return NextResponse.json({ received: true, deferred: 'service_role_not_configured' })
  }

  const { data: tx } = await service
    .from('market_paychangu_txs')
    .select('tx_ref, kind, purchase_id, order_id, amount_mwk')
    .eq('tx_ref', txRef)
    .maybeSingle()

  if (!tx) {
    return NextResponse.json({ received: true, unknown_tx: true })
  }

  const verified = await verifyPayChanguTransaction(txRef)
  if (verified.status === 'paid' && verified.currency === 'MWK' && verified.amountMwk >= tx.amount_mwk) {
    if (tx.kind === 'purchase' && tx.purchase_id) {
      await service.rpc('market_purchase_payment', {
        p_purchase: tx.purchase_id,
        p_kind: 'paid',
        p_amount: tx.amount_mwk,
        p_reference: verified.reference,
        p_key: tx.tx_ref,
      })
    } else if (tx.kind === 'sale' && tx.order_id) {
      await service.rpc('market_sale_payment', {
        p_order: tx.order_id,
        p_kind: 'paid',
        p_amount: tx.amount_mwk,
        p_reference: verified.reference,
        p_key: tx.tx_ref,
      })
    }
    await service.from('market_paychangu_txs').update({ status: 'paid', provider_ref: verified.reference }).eq('tx_ref', txRef)
  } else if (verified.status === 'failed') {
    if (tx.kind === 'purchase' && tx.purchase_id) {
      await service.rpc('market_purchase_payment', {
        p_purchase: tx.purchase_id,
        p_kind: 'failed',
        p_amount: 0,
        p_reference: verified.reference,
        p_key: tx.tx_ref,
      })
    } else if (tx.kind === 'sale' && tx.order_id) {
      await service.rpc('market_sale_payment', {
        p_order: tx.order_id,
        p_kind: 'failed',
        p_amount: 0,
        p_reference: verified.reference,
        p_key: tx.tx_ref,
      })
    }
    await service.from('market_paychangu_txs').update({ status: 'failed', provider_ref: verified.reference }).eq('tx_ref', txRef)
  }

  return NextResponse.json({ received: true })
}
