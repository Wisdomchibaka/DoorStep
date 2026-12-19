'use client'
import { useState } from 'react'
export function Share({ title = 'Doorstep', description = 'View it on Doorstep.', url }: { title?: string; description?: string; url?: string }) {
  const [message, setMessage] = useState('')
  async function share() {
    const target = new URL(url || window.location.href, window.location.origin).toString()
    try {
      if (navigator.share) {
        await navigator.share({ title, text: description, url: target })
        setMessage('Choose WhatsApp, then My Status, to share this link.')
      } else {
        await navigator.clipboard.writeText(`${title} · ${description} ${target}`)
        setMessage('Link copied. Paste it into your WhatsApp Status.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Sharing is unavailable here. Copy the page link from your browser to share it.')
    }
  }
  return <div className="share-action"><button className="secondary" onClick={share}>Share to WhatsApp Status</button>{message && <small role="status">{message}</small>}</div>
}
