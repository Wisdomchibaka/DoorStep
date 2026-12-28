import { createHmac, timingSafeEqual } from 'node:crypto'

const PAYCHANGU_BASE = 'https://api.paychangu.com'

function getSecretKey(): string {
  const key = process.env.PAYCHANGU_SECRET_KEY?.trim()
  if (!key) {
    throw new Error('PAYCHANGU_SECRET_KEY is not configured on the server.')
  }
  return key
}

export async function initializePayChanguCheckout(params: {
  txRef: string
  amountMwk: number
  email: string
  firstName: string
  lastName: string
  callbackUrl: string
  returnUrl: string
  title: string
  description: string
}): Promise<{ checkoutUrl: string }> {
  const secretKey = getSecretKey()

  const res = await fetch(`${PAYCHANGU_BASE}/hosted-payment-page`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      secret_key: secretKey,
      cb_url: params.callbackUrl,
      return_url: params.returnUrl,
      tx_ref: params.txRef,
      amount: Math.round(params.amountMwk),
      currency: 'MWK',
      email: params.email,
      first_name: params.firstName,
      last_name: params.lastName,
      customization: {
        title: params.title,
        description: params.description,
      },
    }),
  })

  const json = await res.json().catch(() => ({}))
  const checkoutUrl = json?.data?.checkout_url || json?.checkout_url
  if (!res.ok || !checkoutUrl) {
    throw new Error(json?.message || 'Could not start PayChangu checkout.')
  }

  return { checkoutUrl: String(checkoutUrl) }
}

export async function verifyPayChanguTransaction(txRef: string): Promise<{
  ok: boolean
  status: string
  amount: number
  currency: string
  reference: string
  providerRef: string
  raw: Record<string, unknown>
}> {
  const secretKey = getSecretKey()

  const res = await fetch(`${PAYCHANGU_BASE}/verify-payment/${encodeURIComponent(txRef)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  const data = (json?.data && typeof json.data === 'object' ? json.data : json) as Record<
    string,
    unknown
  >

  const status = String(data?.status || json?.status || '').toLowerCase()
  const amount = Math.round(Number(data?.amount || 0))
  const currency = String(data?.currency || 'MWK').toUpperCase()
  const reference = String(data?.tx_ref || txRef)
  const providerRef = String(data?.reference || data?.ref_id || data?.trans_id || '')

  return {
    ok: res.ok && status === 'success',
    status,
    amount,
    currency,
    reference,
    providerRef,
    raw: json,
  }
}

export function verifyPayChanguWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret =
    process.env.PAYCHANGU_WEBHOOK_SECRET?.trim() || process.env.PAYCHANGU_SECRET_KEY?.trim()
  if (!secret || !signatureHeader) return false

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signatureHeader.trim(), 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function getPayChanguMobileMoneyOperators(): Promise<
  Array<{ name: string; ref_id: string }>
> {
  const secretKey = getSecretKey()
  const res = await fetch(`${PAYCHANGU_BASE}/mobile-money`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  })
  const json = await res.json().catch(() => ({}))
  const list = Array.isArray(json?.data) ? json.data : []
  return list
    .filter((x: unknown): x is { name: string; ref_id: string } =>
      Boolean(x && typeof x === 'object' && 'name' in x && 'ref_id' in x)
    )
    .map((x: { name: string; ref_id: string }) => ({ name: x.name, ref_id: x.ref_id }))
}

export async function initiatePayChanguMobileMoneyPayout(params: {
  operatorRefId: string
  mobile: string
  amountMwk: number
  chargeId: string
}): Promise<{ ok: boolean; providerRef: string; status: string; raw: Record<string, unknown> }> {
  const secretKey = getSecretKey()
  const res = await fetch(`${PAYCHANGU_BASE}/mobile-money/payouts/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      mobile_money_operator_ref_id: params.operatorRefId,
      mobile: params.mobile,
      amount: String(Math.round(params.amountMwk)),
      charge_id: params.chargeId,
    }),
  })

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  const data = (json?.data && typeof json.data === 'object' ? json.data : {}) as Record<
    string,
    unknown
  >
  return {
    ok: res.ok && String(json?.status || '').toLowerCase() === 'success',
    providerRef: String(data?.ref_id || data?.trans_id || params.chargeId),
    status: String(data?.status || (res.ok ? 'pending' : 'failed')),
    raw: json,
  }
}
