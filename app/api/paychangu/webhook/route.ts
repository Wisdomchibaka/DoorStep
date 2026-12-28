import { NextResponse, type NextRequest } from 'next/server'
import { verifyPayChanguTransaction, verifyPayChanguWebhookSignature } from '@/lib/paychangu'
import { createServiceClient } from '@/lib/supabase/service'

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const sig =
    request.headers.get('signature') ||
    request.headers.get('x-paychangu-signature') ||
    request.headers.get('verif-hash')

  if (!verifyPayChanguWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const payload = JSON.parse(rawBody || '{}') as Record<string, unknown>
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<
    string,
    unknown
  >
  const txRef = String(data.tx_ref || payload.tx_ref || '')
  if (!txRef) {
    return NextResponse.json({ error: 'Missing tx_ref' }, { status: 400 })
  }

  const service = createServiceClient()
  if (!service) {
    return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 })
  }

  // Always verify transaction directly with PayChangu before fulfilling
  const verified = await verifyPayChanguTransaction(txRef)
  if (!verified.ok) {
    return NextResponse.json({ ok: false, status: verified.status }, { status: 200 })
  }

  const { data: result, error } = await service.rpc('fulfill_paychangu_payment', {
    p_tx_ref: verified.reference,
    p_provider_ref: verified.providerRef,
    p_amount_mwk: verified.amount,
    p_currency: verified.currency,
    p_raw_response: verified.raw,
    p_webhook_verified: true,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, result })
}
