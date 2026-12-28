'use client'

import { useState } from 'react'
import { saveProductAction } from '@/app/sell/actions'
import { PhotoUploader } from '@/components/PhotoUploader'
import { SubmitButton } from '@/components/SubmitButton'

type CategoryOption = { id: string; name: string }

export function ProductForm({
  userId,
  categories,
  initial,
}: {
  userId: string
  categories: CategoryOption[]
  initial?: {
    id: string
    title: string
    category_id: string | null
    price_mwk: number
    stock: number
    unit: string
    description: string
    status: 'draft' | 'active' | 'hidden'
    images: string[]
  }
}) {
  const [images, setImages] = useState<string[]>(initial?.images || [])

  return (
    <form action={saveProductAction} className="card form">
      {initial?.id && <input type="hidden" name="product_id" value={initial.id} />}
      <input type="hidden" name="product_images_json" value={JSON.stringify(images)} />

      <label>
        Product name
        <input
          name="title"
          required
          minLength={2}
          maxLength={160}
          defaultValue={initial?.title || ''}
          placeholder="e.g. Chitenje Tote Bag"
        />
      </label>

      <label>
        Category
        <select name="category_id" defaultValue={initial?.category_id || ''}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label>
          Price (MK)
          <input
            name="price_mwk"
            type="number"
            min={1}
            step={1}
            required
            defaultValue={initial?.price_mwk || ''}
            placeholder="5000"
          />
        </label>
        <label>
          Stock
          <input
            name="stock"
            type="number"
            min={0}
            step={1}
            required
            defaultValue={initial?.stock ?? 1}
          />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label>
          Unit
          <input
            name="unit"
            maxLength={30}
            defaultValue={initial?.unit || 'item'}
            placeholder="item, pack, kg"
          />
        </label>
        <label>
          Visibility
          <select name="status" defaultValue={initial?.status === 'hidden' ? 'hidden' : 'active'}>
            <option value="active">Visible in shop</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>
      </div>

      <label>
        Description
        <textarea
          name="description"
          maxLength={3000}
          rows={4}
          defaultValue={initial?.description || ''}
          placeholder="Condition, size, colours, or pickup details"
        />
      </label>

      <PhotoUploader
        userId={userId}
        bucket="product-photos"
        maxFiles={5}
        initialUrls={images}
        onChange={setImages}
        label="Product photos (up to 5, compressed WebP)"
      />

      <SubmitButton pendingLabel="Saving product…">
        {initial?.id ? 'Save changes' : 'Publish product'}
      </SubmitButton>
    </form>
  )
}
