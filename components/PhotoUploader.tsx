'use client'

import { useState } from 'react'
import { uploadCompressedImage } from '@/lib/image-upload'

export function PhotoUploader({
  userId,
  bucket,
  maxFiles = 5,
  initialUrls = [],
  onChange,
  label = 'Photos',
}: {
  userId: string
  bucket: 'product-photos' | 'shop-media'
  maxFiles?: number
  initialUrls?: string[]
  onChange: (urls: string[]) => void
  label?: string
}) {
  const [urls, setUrls] = useState<string[]>(initialUrls)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setError('')
    setUploading(true)
    try {
      const remaining = Math.max(0, maxFiles - urls.length)
      const picked = Array.from(files).slice(0, remaining)
      const uploaded: string[] = []
      for (const file of picked) {
        const url = await uploadCompressedImage(
          file,
          bucket,
          userId,
          bucket === 'shop-media' ? 800 : 1200
        )
        uploaded.push(url)
      }
      const next = [...urls, ...uploaded].slice(0, maxFiles)
      setUrls(next)
      onChange(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Try a smaller photo.')
    } finally {
      setUploading(false)
    }
  }

  function removeAt(index: number) {
    const next = urls.filter((_, i) => i !== index)
    setUrls(next)
    onChange(next)
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="row between wrap">
        <strong style={{ fontSize: '0.92rem' }}>
          {label} ({urls.length}/{maxFiles})
        </strong>
        {urls.length < maxFiles && (
          <label
            className="secondary"
            style={{
              padding: '8px 14px',
              minHeight: 40,
              fontSize: '0.86rem',
              cursor: uploading ? 'wait' : 'pointer',
            }}
          >
            {uploading ? 'Compressing…' : maxFiles === 1 ? 'Choose photo' : 'Add photos'}
            <input
              type="file"
              accept="image/*"
              multiple={maxFiles > 1}
              disabled={uploading}
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        )}
      </div>

      {error && <p className="notice error">{error}</p>}

      {urls.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {urls.map((url, idx) => (
            <div
              key={url + idx}
              style={{
                position: 'relative',
                width: 82,
                height: 82,
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid var(--ds-border)',
                background: 'var(--ds-surface-muted)',
              }}
            >
              <img
                src={url}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removeAt(idx)}
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: 'rgba(15, 23, 42, 0.78)',
                  color: '#fff',
                  fontSize: '0.8rem',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
