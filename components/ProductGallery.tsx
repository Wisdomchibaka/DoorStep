'use client'

import { useRef, useState } from 'react'
import { Photo } from '@/components/UI'

export function ProductGallery({ photos, title }: { photos: Array<{url:string}>; title: string }) {
  const [selected, setSelected] = useState(0)
  const touchStart = useRef<{x:number,y:number} | null>(null)
  const index = selected < photos.length ? selected : 0
  const current = photos[index]?.url || null
  const move = (direction:number) => {
    if (photos.length > 1) setSelected((index + direction + photos.length) % photos.length)
  }
  return <div className="product-gallery" aria-label="Product photos">
    <div className="hero-photo gallery-main" tabIndex={photos.length > 1 ? 0 : undefined}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
      onTouchStart={event => { const touch = event.touches[0]; touchStart.current = {x:touch.clientX,y:touch.clientY} }}
      onTouchEnd={event => {
        const start = touchStart.current; touchStart.current = null
        if (!start) return
        const touch = event.changedTouches[0], dx = touch.clientX-start.x, dy = touch.clientY-start.y
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1)
      }}>
      <Photo src={current} label={title}/>
      {photos.length > 1 && <div className="gallery-controls">
        <button type="button" onClick={() => move(-1)} aria-label="Previous photo">‹</button>
        <span aria-live="polite">{index+1} / {photos.length}</span>
        <button type="button" onClick={() => move(1)} aria-label="Next photo">›</button>
      </div>}
    </div>
    {photos.length > 1 && <div className="product-gallery-thumbs" aria-label="Product photos">
      {photos.map((photo,photoIndex) => <button type="button" key={photo.url+'-'+photoIndex} className={photoIndex === index ? 'selected' : ''} onClick={() => setSelected(photoIndex)} aria-label={'Show photo '+(photoIndex+1)} aria-pressed={photoIndex === index}>
        <Photo src={photo.url} label={title+' photo '+(photoIndex+1)}/>
      </button>)}
    </div>}
  </div>
}
