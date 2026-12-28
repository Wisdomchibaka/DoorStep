'use client'

import { useState } from 'react'
import { updateShopSettingsAction } from '@/app/sell/actions'
import { PhotoUploader } from '@/components/PhotoUploader'
import { SubmitButton } from '@/components/SubmitButton'

type CampusOption = { id: string; name: string; short_name: string }

export function ShopSettingsForm({
  userId,
  campuses,
  shop,
  payout,
}: {
  userId: string
  campuses: CampusOption[]
  shop: {
    id: string
    name: string
    campus_id: string | null
    tagline: string
    story: string
    logo_url: string | null
    low_stock_threshold: number
  }
  payout: {
    payout_provider: string
    payout_number: string
    payout_account_name: string
  }
}) {
  const [logo, setLogo] = useState<string[]>(shop.logo_url ? [shop.logo_url] : [])

  return (
    <form action={updateShopSettingsAction} className="card form">
      <input type="hidden" name="shop_id" value={shop.id} />
      <input type="hidden" name="logo_url" value={logo[0] || ''} />

      <label>
        Shop name
        <input name="name" required minLength={2} maxLength={80} defaultValue={shop.name} />
      </label>

      <label>
        Location / Area
        <select name="campus_id" defaultValue={shop.campus_id || ''}>
          <option value="">Select location</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.short_name} · {c.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Tagline
        <input name="tagline" maxLength={140} defaultValue={shop.tagline} />
      </label>

      <label>
        About your shop
        <textarea name="story" maxLength={1000} defaultValue={shop.story} />
      </label>

      <PhotoUploader
        userId={userId}
        bucket="shop-media"
        maxFiles={1}
        initialUrls={logo}
        onChange={setLogo}
        label="Shop logo"
      />

      <label>
        Low stock alert threshold
        <input
          name="low_stock_threshold"
          type="number"
          min={0}
          max={500}
          defaultValue={shop.low_stock_threshold}
        />
      </label>

      <hr style={{ border: 0, borderTop: '1px solid var(--ds-border)', margin: '6px 0' }} />
      <h3>Private Payout Details</h3>

      <label>
        Payout provider
        <select name="payout_provider" defaultValue={payout.payout_provider || 'Airtel Money'}>
          <option value="Airtel Money">Airtel Money</option>
          <option value="TNM Mpamba">TNM Mpamba</option>
          <option value="National Bank">National Bank</option>
          <option value="Standard Bank">Standard Bank</option>
          <option value="FDH Bank">FDH Bank</option>
        </select>
      </label>

      <label>
        Phone or account number
        <input name="payout_number" required defaultValue={payout.payout_number} />
      </label>

      <label>
        Account name
        <input name="payout_account_name" required defaultValue={payout.payout_account_name} />
      </label>

      <SubmitButton pendingLabel="Saving…">Save shop settings</SubmitButton>
    </form>
  )
}
