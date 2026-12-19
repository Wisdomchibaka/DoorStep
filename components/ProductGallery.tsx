'use client'

import { useState } from 'react'
import { Photo } from '@/components/UI'

export function ProductGallery({ photos, title }: { photos: Array<{url:string}>; title: string }) {
  const [selected, setSelected] = useState(0)
  const current = photos[selected]?.url || photos[0]?.url || null
  return <div className="product-gallery">
    <div className="hero-photo"><Photo src={current} label={title}/></div>
    {photos.length > 1 && <div className="product-gallery-thumbs" aria-label="Product photos">
      {photos.map((photo,index) => <button type="button" key={photo.url} className={index === selected ? 'selected' : ''} onClick={() => setSelected(index)} aria-label={'Show photo '+(index+1)} aria-pressed={index === selected}>
        <Photo src={photo.url} label={title+' photo '+(index+1)}/>
      </button>)}
    </div>}
  </div>
}
