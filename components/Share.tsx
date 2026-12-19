'use client'
import { useState } from 'react'
export function Share({ title = 'Doorstep' }: { title?: string }) {
  const [message, setMessage] = useState('')
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title, url: window.location.href })
      else { await navigator.clipboard.writeText(window.location.href); setMessage('Link copied. Paste it into WhatsApp Status.') }
    } catch { setMessage('Sharing was cancelled or unavailable.') }
  }
  return <div><button className="secondary" onClick={share}>Share to WhatsApp Status</button>{message && <small role="status">{message}</small>}</div>
}
