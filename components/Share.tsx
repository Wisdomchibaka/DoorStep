'use client'
import { useState } from 'react'

export function Share({ title = 'DoorStep', description = 'View it on DoorStep.', url, label = 'Share on WhatsApp' }: {
  title?: string
  description?: string
  url?: string
  label?: string
}) {
  const [message, setMessage] = useState('')

  async function share() {
    const target = new URL(url || window.location.href, window.location.origin).toString()
    const text = [title, description, target].filter(Boolean).join(' · ')
    const whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(text)

    try {
      // Open WhatsApp synchronously from the click so browsers do not block the popup.
      const opened = window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
      if (opened) {
        setMessage('WhatsApp opened. Choose a contact, group or Status to share this link.')
        return
      }
      await navigator.clipboard.writeText(text)
      setMessage('Link copied. Paste it into WhatsApp or your Status.')
    } catch {
      setMessage('WhatsApp could not open. Copy this page link from your browser to share it.')
    }
  }

  return <div className="share-action">
    <button className="secondary" type="button" onClick={share}>{label}</button>
    {message && <small role="status">{message}</small>}
  </div>
}
