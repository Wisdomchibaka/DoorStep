'use client'

export function StorefrontScrollControls({ targetId }: { targetId: string }) {
  function scroll(direction: -1 | 1) {
    const track = document.getElementById(targetId)
    if (track) track.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' })
  }

  return <div className="storefront-scroll-controls" aria-label="New arrivals controls">
    <button type="button" aria-label="Previous products" onClick={() => scroll(-1)}>‹</button>
    <button type="button" aria-label="Next products" onClick={() => scroll(1)}>›</button>
  </div>
}
