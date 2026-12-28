'use client'

import { useEffect, useState } from 'react'
import { createShopWithFirstProductAction } from '@/app/sell/actions'
import { PhotoUploader } from '@/components/PhotoUploader'
import { SubmitButton } from '@/components/SubmitButton'
import { money } from '@/components/UI'
import { parseBulkCategories, toSlug } from '@/lib/slug'

type CampusOption = { id: string; name: string; short_name: string }

const DRAFT_KEY = 'doorstep-open-shop-draft-v1'
const STEPS = ['Name & Logo', 'Location', 'Categories', 'Payout', 'First Product', 'Preview']

export function ShopOpenWizard({
  userId,
  campuses,
  initialError = '',
}: {
  userId: string
  campuses: CampusOption[]
  initialError?: string
}) {
  const [step, setStep] = useState(0)
  const [shopName, setShopName] = useState('')
  const [shopSlug, setShopSlug] = useState('')
  const [tagline, setTagline] = useState('')
  const [story, setStory] = useState('')
  const [logoUrl, setLogoUrl] = useState<string[]>([])
  const [campusId, setCampusId] = useState(campuses[0]?.id || '')
  const [categoriesRaw, setCategoriesRaw] = useState('')
  const [payoutProvider, setPayoutProvider] = useState('Airtel Money')
  const [payoutNumber, setPayoutNumber] = useState('')
  const [payoutAccountName, setPayoutAccountName] = useState('')
  const [productTitle, setProductTitle] = useState('')
  const [productCategory, setProductCategory] = useState('')
  const [productPrice, setProductPrice] = useState('')
  const [productStock, setProductStock] = useState('1')
  const [productUnit, setProductUnit] = useState('item')
  const [productDescription, setProductDescription] = useState('')
  const [productImages, setProductImages] = useState<string[]>([])
  const [stepError, setStepError] = useState(initialError)
  const [draftLoaded, setDraftLoaded] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY)
      if (saved) {
        const d = JSON.parse(saved)
        if (typeof d.step === 'number') setStep(Math.min(STEPS.length - 1, Math.max(0, d.step)))
        if (typeof d.shopName === 'string') setShopName(d.shopName)
        if (typeof d.shopSlug === 'string') setShopSlug(d.shopSlug)
        if (typeof d.tagline === 'string') setTagline(d.tagline)
        if (typeof d.story === 'string') setStory(d.story)
        if (Array.isArray(d.logoUrl)) setLogoUrl(d.logoUrl)
        if (typeof d.campusId === 'string' && d.campusId) setCampusId(d.campusId)
        if (typeof d.categoriesRaw === 'string') setCategoriesRaw(d.categoriesRaw)
        if (typeof d.payoutProvider === 'string') setPayoutProvider(d.payoutProvider)
        if (typeof d.payoutNumber === 'string') setPayoutNumber(d.payoutNumber)
        if (typeof d.payoutAccountName === 'string') setPayoutAccountName(d.payoutAccountName)
        if (typeof d.productTitle === 'string') setProductTitle(d.productTitle)
        if (typeof d.productCategory === 'string') setProductCategory(d.productCategory)
        if (typeof d.productPrice === 'string') setProductPrice(d.productPrice)
        if (typeof d.productStock === 'string') setProductStock(d.productStock)
        if (typeof d.productUnit === 'string') setProductUnit(d.productUnit)
        if (typeof d.productDescription === 'string') setProductDescription(d.productDescription)
        if (Array.isArray(d.productImages)) setProductImages(d.productImages)
      }
    } catch {
      // ignore invalid draft
    } finally {
      setDraftLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!draftLoaded) return
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          step,
          shopName,
          shopSlug,
          tagline,
          story,
          logoUrl,
          campusId,
          categoriesRaw,
          payoutProvider,
          payoutNumber,
          payoutAccountName,
          productTitle,
          productCategory,
          productPrice,
          productStock,
          productUnit,
          productDescription,
          productImages,
        })
      )
    } catch {
      // ignore storage quota errors
    }
  }, [
    draftLoaded,
    step,
    shopName,
    shopSlug,
    tagline,
    story,
    logoUrl,
    campusId,
    categoriesRaw,
    payoutProvider,
    payoutNumber,
    payoutAccountName,
    productTitle,
    productCategory,
    productPrice,
    productStock,
    productUnit,
    productDescription,
    productImages,
  ])

  const parsedCategories = parseBulkCategories(categoriesRaw)
  const selectedCampus = campuses.find((c) => c.id === campusId)

  function nextStep() {
    setStepError('')
    if (step === 0 && shopName.trim().length < 2) {
      setStepError('Enter a shop name (at least 2 characters).')
      return
    }
    if (step === 1 && !campusId) {
      setStepError('Choose your location.')
      return
    }
    if (step === 3 && (!payoutNumber.trim() || !payoutAccountName.trim())) {
      setStepError('Enter your mobile money or bank payout number and account name.')
      return
    }
    if (step === 4) {
      const p = Number(productPrice)
      const s = Number(productStock)
      if (productTitle.trim().length < 2 || !Number.isInteger(p) || p < 1 || !Number.isInteger(s) || s < 0) {
        setStepError('Enter a valid product name, whole MWK price, and stock.')
        return
      }
    }
    setStep((v) => Math.min(STEPS.length - 1, v + 1))
  }

  return (
    <form
      action={createShopWithFirstProductAction}
      onSubmit={() => {
        try {
          localStorage.removeItem(DRAFT_KEY)
        } catch {
          // ignore
        }
      }}
      className="card form"
    >
      <input type="hidden" name="shop_name" value={shopName} />
      <input type="hidden" name="shop_slug" value={shopSlug || toSlug(shopName, 'shop')} />
      <input type="hidden" name="tagline" value={tagline} />
      <input type="hidden" name="story" value={story} />
      <input type="hidden" name="logo_url" value={logoUrl[0] || ''} />
      <input type="hidden" name="campus_id" value={campusId} />
      <input type="hidden" name="categories_raw" value={categoriesRaw} />
      <input type="hidden" name="payout_provider" value={payoutProvider} />
      <input type="hidden" name="payout_number" value={payoutNumber} />
      <input type="hidden" name="payout_account_name" value={payoutAccountName} />
      <input type="hidden" name="product_title" value={productTitle} />
      <input type="hidden" name="product_category" value={productCategory} />
      <input type="hidden" name="product_price" value={productPrice} />
      <input type="hidden" name="product_stock" value={productStock} />
      <input type="hidden" name="product_unit" value={productUnit} />
      <input type="hidden" name="product_description" value={productDescription} />
      <input type="hidden" name="product_images_json" value={JSON.stringify(productImages)} />

      {/* Progress pills */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx <= step && setStep(idx)}
            disabled={idx > step}
            style={{
              flex: 'none',
              padding: '7px 11px',
              borderRadius: 999,
              border: '1px solid',
              borderColor: step === idx ? 'var(--ds-primary)' : 'var(--ds-border)',
              background: step === idx ? 'var(--ds-primary-tint)' : 'var(--ds-surface)',
              color: step === idx ? 'var(--ds-primary-deep)' : 'var(--ds-muted)',
              fontSize: '0.78rem',
              fontWeight: 700,
              opacity: idx > step ? 0.5 : 1,
            }}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      {stepError && <p className="notice error">{stepError}</p>}

      {step === 0 && (
        <div className="form">
          <h2>1. Shop name & logo</h2>
          <label>
            Shop name
            <input
              value={shopName}
              onChange={(e) => {
                setShopName(e.target.value)
                if (!shopSlug) setShopSlug(toSlug(e.target.value, ''))
              }}
              placeholder="e.g. Chirunga Tech & Snacks"
              maxLength={80}
              required
            />
          </label>
          <label>
            Short shop link (/s/...)
            <input
              value={shopSlug}
              onChange={(e) => setShopSlug(toSlug(e.target.value, ''))}
              placeholder="e.g. chirunga-tech"
              maxLength={48}
            />
          </label>
          <label>
            Tagline (optional)
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fast delivery across Blantyre"
              maxLength={140}
            />
          </label>
          <label>
            About your shop (optional)
            <textarea
              value={story}
              onChange={(e) => setStory(e.target.value)}
              placeholder="What do you sell and when are you open?"
              maxLength={1000}
            />
          </label>
          <PhotoUploader
            userId={userId}
            bucket="shop-media"
            maxFiles={1}
            initialUrls={logoUrl}
            onChange={setLogoUrl}
            label="Shop logo (optional)"
          />
        </div>
      )}

      {step === 1 && (
        <div className="form">
          <h2>2. Choose your location</h2>
          <p className="muted">Buyers in this area will discover your shop first.</p>
          <label>
            Location / Area
            <select value={campusId} onChange={(e) => setCampusId(e.target.value)} required>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.short_name} · {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="form">
          <h2>3. Shop categories</h2>
          <p className="muted">
            Add your own categories separated by commas or new lines. Duplicates are ignored.
          </p>
          <label>
            Categories
            <textarea
              value={categoriesRaw}
              onChange={(e) => setCategoriesRaw(e.target.value)}
              placeholder="Snacks, Drinks, Stationery, Phone Accessories"
              rows={4}
            />
          </label>
          {parsedCategories.length > 0 && (
            <div className="row wrap" style={{ gap: 6 }}>
              {parsedCategories.map((c) => (
                <span key={c} className="badge green">
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="form">
          <h2>4. Payout number</h2>
          <p className="muted">
            Where DoorStep sends your money after delivery is confirmed. Kept private — buyers never see this.
          </p>
          <label>
            Payout provider
            <select value={payoutProvider} onChange={(e) => setPayoutProvider(e.target.value)}>
              <option value="Airtel Money">Airtel Money</option>
              <option value="TNM Mpamba">TNM Mpamba</option>
              <option value="National Bank">National Bank</option>
              <option value="Standard Bank">Standard Bank</option>
              <option value="FDH Bank">FDH Bank</option>
            </select>
          </label>
          <label>
            Phone or account number
            <input
              value={payoutNumber}
              onChange={(e) => setPayoutNumber(e.target.value)}
              placeholder="e.g. 0999 123 456"
              required
            />
          </label>
          <label>
            Account name
            <input
              value={payoutAccountName}
              onChange={(e) => setPayoutAccountName(e.target.value)}
              placeholder="Registered name on the number/account"
              required
            />
          </label>
        </div>
      )}

      {step === 4 && (
        <div className="form">
          <h2>5. Add your first product</h2>
          <label>
            Product name
            <input
              value={productTitle}
              onChange={(e) => setProductTitle(e.target.value)}
              placeholder="e.g. USB-C Fast Charger"
              maxLength={160}
              required
            />
          </label>
          {parsedCategories.length > 0 && (
            <label>
              Category
              <select
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
              >
                <option value="">No category</option>
                {parsedCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>
              Price (MK)
              <input
                type="number"
                min={1}
                step={1}
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                placeholder="5000"
                required
              />
            </label>
            <label>
              Stock
              <input
                type="number"
                min={0}
                step={1}
                value={productStock}
                onChange={(e) => setProductStock(e.target.value)}
                required
              />
            </label>
          </div>
          <label>
            Sold by (unit)
            <input
              value={productUnit}
              onChange={(e) => setProductUnit(e.target.value)}
              placeholder="item, pack, plate"
            />
          </label>
          <label>
            Description
            <textarea
              value={productDescription}
              onChange={(e) => setProductDescription(e.target.value)}
              placeholder="Condition, size, or pickup notes"
            />
          </label>
          <PhotoUploader
            userId={userId}
            bucket="product-photos"
            maxFiles={5}
            initialUrls={productImages}
            onChange={setProductImages}
            label="Product photos (up to 5)"
          />
        </div>
      )}

      {step === 5 && (
        <div className="form">
          <h2>6. Preview & submit for approval</h2>
          <div className="notice">
            <strong>{shopName}</strong> · {selectedCampus?.short_name}
            <br />
            <small className="muted">/s/{shopSlug || toSlug(shopName, 'shop')}</small>
            {tagline && <p style={{ marginTop: 6 }}>{tagline}</p>}
            {parsedCategories.length > 0 && (
              <p className="muted" style={{ marginTop: 6 }}>
                Categories: {parsedCategories.join(', ')}
              </p>
            )}
          </div>
          <div className="notice">
            <strong>Payout (private):</strong> {payoutProvider} · {payoutNumber} ({payoutAccountName})
          </div>
          <div className="notice">
            <strong>First product:</strong> {productTitle} — {money(productPrice)} ({productStock} {productUnit} in stock)
          </div>
          <p className="muted">
            Your draft is saved automatically. Submit now to send your shop for admin approval.
          </p>
        </div>
      )}

      <div className="row between" style={{ marginTop: 6 }}>
        <button
          type="button"
          className="secondary"
          disabled={step === 0}
          onClick={() => {
            setStepError('')
            setStep((v) => Math.max(0, v - 1))
          }}
        >
          Back
        </button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="primary" onClick={nextStep}>
            Continue
          </button>
        ) : (
          <SubmitButton pendingLabel="Submitting…">Submit for approval</SubmitButton>
        )}
      </div>
    </form>
  )
}
