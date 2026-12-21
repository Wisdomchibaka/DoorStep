import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { verifyPayChanguTransaction } from '@/lib/marketplace/paychangu'
import { marketplaceEnabled } from '@/lib/marketplace/config'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  if (!marketplaceEnabled()) return NextResponse.redirect(new URL('/shop', request.url))
  const txRef = request.nextUrl.searchParams.get('tx_ref') || ''
  if (!UUID_RE.test(txRef)) return NextResponse.redirect(new URL('/marketplace', request.url))

  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/auth', request.url))

  const { data: tx } = await db
    .from('market_paychangu_txs' as never)
    .select('tx_ref, kind, purchase_id, order_id, amount_mwk, status')
    .eq('tx_ref', txRef)
    .maybeSingle() as {
      data: {
        tx_ref: string
        kind: 'purchase' | 'sale'
        purchase_id: string | null
        order_id: string | null
        amount_mwk: number
        status: string
      } | null
    }

  if (!tx) return NextResponse.redirect(new URL('/marketplace', request.url))
  const targetUrl = tx.kind === 'purchase'
    ? `/marketplace/purchases/${tx.purchase_id}`
    : `/orders/${tx.order_id}`

  try {
    const verified = await verifyPayChanguTransaction(txRef)
    if (verified.status === 'paid') {
      if (verified.currency !== 'MWK' || verified.amountMwk < tx.amount_mwk) {
        throw new Error('Verified payment amount does not match the order.')
      }
      if (tx.kind === 'purchase' && tx.purchase_id) {
        const { error } = await db.rpc('market_purchase_payment', {
          p_purchase: tx.purchase_id,
          p_kind: 'paid',
          p_amount: tx.amount_mwk,
          p_reference: verified.reference,
          p_key: tx.tx_ref,
        })
        if (error) throw error
      } else if (tx.kind === 'sale' && tx.order_id) {
        const { error } = await db.rpc('market_sale_payment', {
          p_order: tx.order_id,
          p_kind: 'paid',
          p_amount: tx.amount_mwk,
          p_reference: verified.reference,
          p_key: tx.tx_ref,
        })
        if (error) throw error
      }
    } else if (verified.status === 'failed') {
      if (tx.kind === 'purchase' && tx.purchase_id) {
        await db.rpc('market_purchase_payment', {
          p_purchase: tx.purchase_id,
          p_kind: 'failed',
          p_amount: 0,
          p_reference: verified.reference,
          p_key: tx.tx_ref,
        })
      } else if (tx.kind === 'sale' && tx.order_id) {
        await db.rpc('market_sale_payment', {
          p_order: tx.order_id,
          p_kind: 'failed',
          p_amount: 0,
          p_reference: verified.reference,
          p_key: tx.tx_ref,
        })
      }
    }
    return NextResponse.redirect(new URL(targetUrl, request.url))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment verification failed.'
    return NextResponse.redirect(new URL(`${targetUrl}?error=${encodeURIComponent(message)}`, request.url))
  }
}
