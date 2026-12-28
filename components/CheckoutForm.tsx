'use client'

import { useMemo, useState } from 'react'
import { money } from '@/components/UI'

type CampusOption = { id: string; name: string; short_name: string }
type PickupOption = { id: string; campus_id: string; name: string; description: string }

export function CheckoutForm({
  defaultName,
  defaultPhone,
  defaultCampusId,
  campuses,
  pickupPoints,
  itemsSubtotalMwk,
  transactionFeeMwk,
  deliveryFeeMwk,
}: {
  defaultName: string
  defaultPhone: string
  defaultCampusId: string
  campuses: CampusOption[]
  pickupPoints: PickupOption[]
  itemsSubtotalMwk: number
  transactionFeeMwk: number
  deliveryFeeMwk: number
}) {
  const [buyerName, setBuyerName] = useState(defaultName)
  const [buyerPhone, setBuyerPhone] = useState(defaultPhone)
  const [campusId, setCampusId] = useState(defaultCampusId || campuses[0]?.id || '')
  const [pickupPointId, setPickupPointId] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [checkoutKey] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const campusPickups = useMemo(
    () => pickupPoints.filter((p) => p.campus_id === campusId),
    [pickupPoints, campusId]
  )

  const total = itemsSubtotalMwk + transactionFeeMwk + deliveryFeeMwk

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerName,
          buyerPhone,
          campusId,
          pickupPointId: pickupPointId || campusPickups[0]?.id || null,
          deliveryNote,
          checkoutKey,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.checkoutUrl) {
        setError(data.error || 'Could not start payment. Please try again.')
        setBusy(false)
        return
      }
      window.location.href = data.checkoutUrl
    } catch {
      setError('Network error. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="card form">
      <h2>Delivery Details</h2>
      <div
        className="notice success"
        style={{ margin: 0, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}
      >
        <strong>Delivered by DoorStep</strong>
        <span>Delivery in all campuses</span>
      </div>

      {error && <p className="notice error">{error}</p>}

      <label>
        Your full name
        <input
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          required
          minLength={2}
          maxLength={80}
        />
      </label>

      <label>
        Phone number (for courier handover)
        <input
          type="tel"
          value={buyerPhone}
          onChange={(e) => setBuyerPhone(e.target.value)}
          required
          placeholder="0999 123 456"
        />
      </label>

      <label>
        Where should DoorStep deliver? (Campus or area)
        <select
          value={campusId}
          onChange={(e) => {
            setCampusId(e.target.value)
            setPickupPointId('')
          }}
          required
        >
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.short_name} · {c.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Pickup or delivery point
        <select
          value={pickupPointId || campusPickups[0]?.id || ''}
          onChange={(e) => setPickupPointId(e.target.value)}
        >
          {campusPickups.length === 0 && <option value="">Main pickup point</option>}
          {campusPickups.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Exact address / delivery note (optional)
        <input
          value={deliveryNote}
          onChange={(e) => setDeliveryNote(e.target.value)}
          placeholder="e.g. Area 47 / Hostel Block B, call on arrival"
          maxLength={240}
        />
      </label>

      <div className="notice" style={{ display: 'grid', gap: 6 }}>
        <div className="row between">
          <span>Items</span>
          <strong>{money(itemsSubtotalMwk)}</strong>
        </div>
        <div className="row between">
          <span>Transaction fee</span>
          <strong>{money(transactionFeeMwk)}</strong>
        </div>
        <div className="row between">
          <span>Delivery fee</span>
          <strong>{money(deliveryFeeMwk)}</strong>
        </div>
        <div
          className="row between"
          style={{ paddingTop: 6, borderTop: '1px solid var(--ds-border)', fontSize: '1.08rem' }}
        >
          <strong>Total to pay</strong>
          <strong style={{ color: 'var(--ds-primary-text)' }}>{money(total)}</strong>
        </div>
      </div>

      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Opening PayChangu…' : `Pay ${money(total)} with PayChangu`}
      </button>
      <small className="muted" style={{ textAlign: 'center' }}>
        Stock is reserved for 15 minutes. Payment is held in escrow until delivery is confirmed.
      </small>
    </form>
  )
}
