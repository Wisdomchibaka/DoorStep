'use client'

import { useState } from 'react'
import { postIndividualItemAction } from '@/app/explore/actions'
import { PhotoUploader } from '@/components/PhotoUploader'
import { SubmitButton } from '@/components/SubmitButton'

type LocationOption = { id: string; name: string; short_name: string }

export function QuickPostForm({
  userId,
  locations,
  defaultName,
}: {
  userId: string
  locations: LocationOption[]
  defaultName: string
}) {
  const [images, setImages] = useState<string[]>([])

  return (
    <form action={postIndividualItemAction} className="card form">
      <h2>Post an item to sell</h2>
      <p className="muted">
        No shop required. List what you are selling in seconds — DoorStep handles payment in escrow
        and delivery.
      </p>

      <input type="hidden" name="product_images_json" value={JSON.stringify(images)} />

      <label>
        What are you selling?
        <input
          name="title"
          required
          minLength={2}
          maxLength={160}
          placeholder="e.g. HP Laptop Charger, Sneakers Size 42"
        />
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label>
          Price (MK)
          <input name="price_mwk" type="number" min={1} step={1} required placeholder="15000" />
        </label>
        <label>
          Quantity
          <input name="stock" type="number" min={1} step={1} required defaultValue={1} />
        </label>
      </div>

      <label>
        Your location (for pickup)
        <select name="campus_id" defaultValue={locations[0]?.id || ''}>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.short_name} · {l.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Description & condition
        <textarea
          name="description"
          rows={3}
          maxLength={2000}
          placeholder="New or used, colour, size, or details for the buyer"
        />
      </label>

      <PhotoUploader
        userId={userId}
        bucket="product-photos"
        maxFiles={5}
        initialUrls={images}
        onChange={setImages}
        label="Photos (up to 5)"
      />

      <hr style={{ border: 0, borderTop: '1px solid var(--ds-border)', margin: '4px 0' }} />
      <h3>Where should we send your money?</h3>

      <label>
        Payout provider
        <select name="payout_provider" defaultValue="Airtel Money">
          <option value="Airtel Money">Airtel Money</option>
          <option value="TNM Mpamba">TNM Mpamba</option>
          <option value="National Bank">National Bank</option>
          <option value="Standard Bank">Standard Bank</option>
        </select>
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label>
          Phone / Account number
          <input name="payout_number" required placeholder="0999 123 456" />
        </label>
        <label>
          Account name
          <input name="payout_account_name" required defaultValue={defaultName} />
        </label>
      </div>

      <SubmitButton pendingLabel="Posting…">Post item for sale</SubmitButton>
    </form>
  )
}
