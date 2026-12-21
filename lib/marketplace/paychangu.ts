import { createHmac, timingSafeEqual } from 'node:crypto'

const PAYCHANGU_API = 'https://api.paychangu.com'

export const paychanguConfigured = () => Boolean(process.env.PAYCHANGU_SECRET_KEY?.trim())

export function verifyPayChanguSignature(rawBody: string, signatureHeader: string | null) {
  const secret = process.env.PAYCHANGU_WEBHOOK_SECRET?.trim()
  if (!secret) return true
  if (!signatureHeader) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signatureHeader.trim(), 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function createPayChanguCheckout(input: {
  txRef: string
  amountMwk: number
  email: string
  firstName: string
  lastName?: string
  callbackUrl: string
  returnUrl: string
  title: string
  description: string
}) {
  const secret = process.env.PAYCHANGU_SECRET_KEY?.trim()
  if (!secret) throw new Error('PayChangu is not configured.')
  const response = await fetch(`${PAYCHANGU_API}/payment`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: String(input.amountMwk),
      currency: 'MWK',
      email: input.email,
      first_name: input.firstName,
      last_name: input.lastName || 'DoorStep',
      callback_url: input.callbackUrl,
      return_url: input.returnUrl,
      tx_ref: input.txRef,
      customization: {
        title: input.title.slice(0, 80),
        description: input.description.slice(0, 140),
      },
    }),
  })
  const payload = await response.json().catch(() => null)
  const checkoutUrl = payload?.data?.checkout_url
  if (!response.ok || typeof checkoutUrl !== 'string' || !checkoutUrl) {
    throw new Error(payload?.message || 'Could not start PayChangu checkout.')
  }
  return { checkoutUrl }
}

export async function verifyPayChanguTransaction(txRef: string) {
  const secret = process.env.PAYCHANGU_SECRET_KEY?.trim()
  if (!secret) throw new Error('PayChangu is not configured.')
  const response = await fetch(`${PAYCHANGU_API}/verify-payment/${encodeURIComponent(txRef)}`, {
    headers: {
      Authorization: `Bearer ${secret}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.data) {
    throw new Error(payload?.message || 'Could not verify PayChangu payment.')
  }
  const rawStatus = String(payload.data.status || '').toLowerCase()
  const status = rawStatus === 'success' || rawStatus === 'successful'
    ? 'paid'
    : rawStatus === 'failed' || rawStatus === 'cancelled'
      ? 'failed'
      : 'pending'
  return {
    status: status as 'paid' | 'failed' | 'pending',
    amountMwk: Math.round(Number(payload.data.amount || 0)),
    currency: String(payload.data.currency || 'MWK').toUpperCase(),
    reference: String(payload.data.reference || payload.data.tx_ref || txRef),
  }
}
