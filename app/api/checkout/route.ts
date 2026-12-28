import { NextResponse, type NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { initializePayChanguCheckout } from '@/lib/paychangu'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
    }

    const service = createServiceClient()
    if (!service) {
      return NextResponse.json(
        { error: 'Server payment configuration is missing (SUPABASE_SERVICE_ROLE_KEY).' },
        { status: 500 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const buyerName = String(body.buyerName || '').trim()
    const buyerPhone = String(body.buyerPhone || '').trim()
    const campusId = String(body.campusId || '').trim()
    const pickupPointId = body.pickupPointId ? String(body.pickupPointId).trim() : null
    const deliveryNote = String(body.deliveryNote || '').trim()
    const checkoutKey = String(body.checkoutKey || '').trim()

    if (!buyerName || !buyerPhone || !campusId || !checkoutKey) {
      return NextResponse.json({ error: 'Please complete all required fields.' }, { status: 400 })
    }

    const { data: reserved, error: reserveError } = await service.rpc('reserve_checkout_order', {
      p_buyer_id: user.id,
      p_campus_id: campusId,
      p_pickup_point_id: pickupPointId,
      p_buyer_name: buyerName,
      p_buyer_phone: buyerPhone,
      p_delivery_note: deliveryNote,
      p_checkout_key: checkoutKey,
    })

    if (reserveError || !reserved || reserved.length === 0) {
      return NextResponse.json(
        { error: reserveError?.message || 'Could not reserve stock for your order.' },
        { status: 400 }
      )
    }

    const { order_id: orderId, total_mwk: totalMwk } = reserved[0]
    const txRef = `DS-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`

    const { error: paymentError } = await service.from('payments').insert({
      order_id: orderId,
      tx_ref: txRef,
      provider: 'paychangu',
      amount_mwk: totalMwk,
      currency: 'MWK',
      status: 'pending',
    })

    if (paymentError) {
      return NextResponse.json({ error: 'Could not initialize payment record.' }, { status: 500 })
    }

    const origin = request.nextUrl.origin
    const nameParts = buyerName.split(/\s+/)
    const firstName = nameParts[0] || 'DoorStep'
    const lastName = nameParts.slice(1).join(' ') || 'Buyer'

    const { checkoutUrl } = await initializePayChanguCheckout({
      txRef,
      amountMwk: Number(totalMwk),
      email: user.email || 'buyer@doorsteptech.vercel.app',
      firstName,
      lastName,
      callbackUrl: `${origin}/checkout/return?tx_ref=${encodeURIComponent(txRef)}`,
      returnUrl: `${origin}/checkout/return?tx_ref=${encodeURIComponent(txRef)}`,
      title: 'DoorStep Order',
      description: `Escrow payment for order #${String(orderId).slice(0, 8)}`,
    })

    return NextResponse.json({ checkoutUrl, orderId, txRef })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Checkout failed.' },
      { status: 500 }
    )
  }
}
