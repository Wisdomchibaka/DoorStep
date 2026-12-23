'use client'
import { useState } from 'react'
export function Share({ title = 'DoorStep', description = 'View it on DoorStep.', url, label = 'Share to WhatsApp Status' }: {
  title?: string
  description?: string
  url?: string
  label?: string
}) {
  const [message, setMessage] = useState('')
  async function share() {
    const target = new URL(url || window.location.href, window.location.origin).toString()
    try {
      if (navigator.share) {
        await navigator.share({ title, text: description, url: target })
        setMessage('Choose WhatsApp, then Status or a group, to share this link.')
      } else {
        await navigator.clipboard.writeText(`${title} · ${description} ${target}`)
        setMessage('Link copied. Paste it into a WhatsApp Status or group.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Sharing is unavailable here. Copy the page link from your browser to share it.')
    }
  }
  return <div className="share-action"><button className="secondary" onClick={share}>{label}</button>{message && <small role="status">{message}</small>}</div>
}
