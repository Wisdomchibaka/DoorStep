'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { perform } from '@/app/actions'
import { PhotoInput } from '@/components/PhotoInput'

export type ShopDraft = {
  id?: string
  status?: string
  approval_status?: 'pending' | 'approved' | 'rejected'
  name?: string
  location?: string
  story?: string
  tagline?: string
  phone?: string | null
  whatsapp?: string | null
  email?: string | null
  opening_hours?: string
  warranty_note?: string
  pickup_note?: string
  opening_hours_json?: string
  low_stock_threshold?: number
  show_phone?: boolean
  show_whatsapp?: boolean
  show_email?: boolean
  categories?: string
}

const steps = ['Basics', 'Look and story', 'Contact', 'Categories', 'Review']

export function ShopWizard({ initial = null }: { initial?: ShopDraft | null }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  const [saved, setSaved] = useState(false)
  const editingShop = Boolean(initial?.id)
  const storageKey = 'doorstep-shop-wizard:'+ (initial?.id || 'new')

  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const draft = localStorage.getItem(storageKey)
    if (!draft) return
    try {
      const parsed = JSON.parse(draft) as { values: Record<string, string | boolean>, step: number }
      for (const [name, value] of Object.entries(parsed.values)) {
        const field = form.elements.namedItem(name)
        if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = value === true || value === 'on'
        else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)
          field.value = String(value)
      }
      setStep(Math.min(steps.length - 1, Math.max(0, parsed.step || 0)))
      setSaved(true)
    } catch { localStorage.removeItem(storageKey) }
  }, [storageKey])

  function saveDraft(currentStep = step) {
    const form = formRef.current
    if (!form) return
    const values: Record<string, string | boolean> = {}
    for (const [name, value] of new FormData(form).entries()) {
      if (value instanceof File || name === 'action' || name === 'id' || name === 'returnTo') continue
      values[name] = String(value)
    }
    for (const field of Array.from(form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')))
      values[field.name] = field.checked
    localStorage.setItem(storageKey, JSON.stringify({ values, step: currentStep }))
    setSaved(true)
  }

  function selectStep(next: number) {
    saveDraft(next)
    setStep(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    saveDraft()
    window.setTimeout(() => localStorage.removeItem(storageKey), 15000)
    return undefined
  }

  return <form ref={formRef} action={perform} onInput={() => saveDraft()} onChange={() => saveDraft()} onSubmit={submit} className="card form shop-wizard">
    <input type="hidden" name="action" value={editingShop ? 'updateShop' : 'shop'}/>
    <input type="hidden" name="returnTo" value={'/create?type=shop'+(editingShop ? '&shop='+initial!.id : '')}/>
    {initial && <input type="hidden" name="id" value={initial.id}/>}
    <div className="wizard-progress" aria-label="Shop setup progress">
      {steps.map((label, index) => <button key={label} type="button" className={index === step ? 'selected' : ''} onClick={() => selectStep(index)}>
        <span>{index + 1}</span>{label}
      </button>)}
    </div>
    {saved && <small role="status">Your progress is saved on this device.</small>}
    <section hidden={step !== 0}>
      <h2>Shop basics</h2>
      <label>Shop name<input name="name" defaultValue={initial?.name || ''} maxLength={120} autoComplete="organization"/></label>
      <label>Location<input name="location" defaultValue={initial?.location || ''} maxLength={160} placeholder="Area, town or market"/></label>
      <label>Tagline<input name="tagline" defaultValue={initial?.tagline || ''} maxLength={140} placeholder="A short line about your shop"/></label>
    </section>
    <section hidden={step !== 1}>
      <h2>Shop look and story</h2>
      <label>About your shop<textarea name="description" defaultValue={initial?.story || ''} maxLength={3000} rows={5}/></label>
      <PhotoInput maxDimension={800} label="Shop logo (optional, max 150 KB)"/>
      <PhotoInput name="cover" maxDimension={800} label="Cover photo (optional, max 150 KB)"/>
    </section>
    <section hidden={step !== 2}>
      <h2>Contact customers</h2>
      <p>Your shop WhatsApp number is shown on every published shop page so customers can open a chat with you. You can choose separately whether to show your phone number or email.</p>
      <label>Phone<input name="phone" type="tel" defaultValue={initial?.phone || ''} maxLength={32} placeholder="+265…" autoComplete="tel"/></label>
      <label className="check-row"><input name="show_phone" type="checkbox" defaultChecked={initial?.show_phone || false}/> Show phone number on storefront</label>
      <label>WhatsApp number<input name="whatsapp" type="tel" defaultValue={initial?.whatsapp || ''} maxLength={32} placeholder="+265 991 234 567" autoComplete="tel" required/></label>
      <label>Email<input name="email" type="email" defaultValue={initial?.email || ''} maxLength={254} placeholder="shop@example.com" autoComplete="email"/></label>
      <label className="check-row"><input name="show_email" type="checkbox" defaultChecked={initial?.show_email || false}/> Show email on storefront</label>
      <label>Store hours<input name="opening_hours" defaultValue={initial?.opening_hours || ''} maxLength={180} placeholder="Mon–Sat, 8:00–17:30"/></label>
      <label>Warranty note<input name="warranty_note" defaultValue={initial?.warranty_note || ''} maxLength={240} placeholder="Enter the warranty you actually provide"/></label>
      <label>Pickup note<input name="pickup_note" defaultValue={initial?.pickup_note || ''} maxLength={240} placeholder="Enter pickup availability and terms"/></label>
      <label>Opening time (24-hour)<input name="opening_time" type="time" defaultValue={(() => { try { return initial?.opening_hours_json ? JSON.parse(initial.opening_hours_json).open || '' : '' } catch { return '' } })()}/></label>
      <label>Closing time (24-hour)<input name="closing_time" type="time" defaultValue={(() => { try { return initial?.opening_hours_json ? JSON.parse(initial.opening_hours_json).close || '' : '' } catch { return '' } })()}/></label>
      <label>Low-stock threshold<input name="low_stock_threshold" type="number" min="1" max="1000000000" defaultValue={initial?.low_stock_threshold || 5}/></label>
    </section>
    <section hidden={step !== 3}>
      <h2>Shop categories</h2>
      <p>Enter at least one category. Separate multiple categories with commas.</p>
      <label>Categories<input name="categories" defaultValue={initial?.categories || ''} maxLength={600} placeholder="Fashion, Crafts, Fresh food"/></label>
    </section>
    <section hidden={step !== 4}>
      <h2>Review and publish</h2>
      <p>Check the basics, contact visibility and categories. Your shop will appear in public search only after administrator approval. Approved shops remain public while you edit them.</p>
      <p>At least one contact method and one category are required. Products can be added later.</p>
    </section>
    <div className="row between">
      <button type="button" className="secondary" disabled={step === 0} onClick={() => selectStep(step - 1)}>Back</button>
      {step < steps.length - 1
        ? <button type="button" className="primary" onClick={() => selectStep(step + 1)}>Continue</button>
        : <button className="primary">{editingShop
          ? initial?.approval_status === 'approved' ? 'Save shop changes' : 'Submit for review'
          : 'Submit for review'}</button>}
    </div>
  </form>
}
