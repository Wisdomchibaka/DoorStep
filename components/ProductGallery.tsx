'use client'

import { useState } from 'react'

export function ProductGallery({
  images,
  title,
}: {
  images: Array<{ id: string; url: string }>
  title: string
}) {
  const [selected, setSelected] = useState(0)
  const current = images[selected]?.url || null

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div
        style={{
          width: '100%',
          aspectRatio: '4 / 3',
          maxHeight: 360,
          borderRadius: 16,
          overflow: 'hidden',
          border: '1px solid var(--ds-border)',
          background: 'var(--ds-surface-muted)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {current ? (
          <img
            src={current}
            alt={title}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span className="muted">No photo</span>
        )}
      </div>

      {images.length > 1 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {images.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelected(idx)}
              aria-label={`View photo ${idx + 1}`}
              style={{
                width: 64,
                height: 64,
                flex: 'none',
                borderRadius: 10,
                overflow: 'hidden',
                border: idx === selected ? '2px solid var(--ds-primary)' : '1px solid var(--ds-border)',
                padding: 0,
              }}
            >
              <img
                src={img.url}
                alt=""
                loading="lazy"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
