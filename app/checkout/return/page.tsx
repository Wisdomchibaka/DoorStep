import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Badge } from '@/components/UI'
import { verifyPayChanguTransaction } from '@/lib/paychangu'
import { createServiceClient } from '@/lib/supabase/service'

export default async function CheckoutReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ tx_ref?: string }>
}) {
  const { tx_ref: txRef } = await searchParams

  if (!txRef) {
    return (
      <Frame title="Payment Status" backHref="/orders">
        <div className="card form">
          <h1>Missing payment reference</h1>
          <Link className="primary" href="/orders">
            View my orders
          </Link>
        </div>
      </Frame>
    )
  }

  let statusText = 'pending'
  let orderId: string | null = null
  const service = createServiceClient()

  if (service) {
    const { data: payment } = await service
      .from('payments')
      .select('order_id, status')
      .eq('tx_ref', txRef)
      .maybeSingle()

    orderId = payment?.order_id || null

    if (payment?.status === 'paid') {
      statusText = 'paid'
    } else if (payment?.status === 'refund_flagged') {
      statusText = 'refund_flagged'
    } else {
      try {
        const verified = await verifyPayChanguTransaction(txRef)
        if (verified.ok) {
          const { data: fulfilled } = await service.rpc('fulfill_paychangu_payment', {
            p_tx_ref: verified.reference,
            p_provider_ref: verified.providerRef,
            p_amount_mwk: verified.amount,
            p_currency: verified.currency,
            p_raw_response: verified.raw,
            p_webhook_verified: false,
          })
          statusText = String(fulfilled || 'paid')
        } else {
          statusText = verified.status || 'failed'
        }
      } catch {
        statusText = 'pending'
      }
    }
  }

  return (
    <Frame title="Payment Status" backHref="/orders">
      <div className="card form">
        {statusText === 'paid' ? (
          <>
            <Badge tone="green">Payment confirmed</Badge>
            <h1>Your order is paid!</h1>
            <p className="muted">
              Your money is safely held in DoorStep escrow until you confirm delivery.
            </p>
          </>
        ) : statusText === 'refund_flagged' ? (
          <>
            <Badge tone="amber">Refund flagged</Badge>
            <h1>Stock ran out before payment arrived</h1>
            <p className="muted">
              Your 15-minute reservation expired and another buyer bought the last item. Admin has
              flagged this payment for a full refund.
            </p>
          </>
        ) : (
          <>
            <Badge tone="amber">Payment {statusText}</Badge>
            <h1>Payment not completed yet</h1>
            <p className="muted">
              If you already paid on mobile money, refresh your orders in a moment.
            </p>
          </>
        )}

        <div className="row wrap">
          <Link className="primary" href={orderId ? `/orders/${orderId}` : '/orders'}>
            {orderId ? 'Track this order' : 'View my orders'}
          </Link>
          <Link className="secondary" href="/">
            Back to Home
          </Link>
        </div>
      </div>
    </Frame>
  )
}
