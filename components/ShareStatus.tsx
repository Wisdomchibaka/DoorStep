'use client'

import { useState } from 'react'

type ShareStatusProps = {
  title: string
  subtitle?: string
  priceText?: string
  imageUrl?: string | null
  path: string
  buttonLabel?: string
}

async function loadImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.trim().split(/\s+/)
  let line = ''
  let currentY = y
  let linesDrawn = 0

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(testLine).width > maxWidth && line) {
      linesDrawn++
      if (linesDrawn >= maxLines) {
        ctx.fillText(line.slice(0, Math.max(0, line.length - 1)) + '…', x, currentY)
        return currentY + lineHeight
      }
      ctx.fillText(line, x, currentY)
      line = words[i]
      currentY += lineHeight
    } else {
      line = testLine
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY)
    currentY += lineHeight
  }
  return currentY
}

async function renderStatusPoster(props: ShareStatusProps, fullUrl: string): Promise<Blob> {
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  // Background
  ctx.fillStyle = '#FAFAF8'
  ctx.fillRect(0, 0, W, H)

  // Top DoorStep green banner
  ctx.fillStyle = '#059669'
  ctx.fillRect(0, 0, W, 220)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 64px Inter, Arial, sans-serif'
  ctx.fillText('DoorStep·', 72, 128)

  ctx.fillStyle = '#D1FAE5'
  ctx.font = '600 32px Inter, Arial, sans-serif'
  ctx.fillText('Marketplace · Malawi', 72, 178)

  // Main card container
  const cardX = 64
  const cardY = 270
  const cardW = W - 128
  const cardH = 1360
  ctx.fillStyle = '#FFFFFF'
  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(cardX, cardY, cardW, cardH, 36)
  ctx.fill()
  ctx.stroke()

  // Photo area
  const imgX = cardX + 40
  const imgY = cardY + 40
  const imgW = cardW - 80
  const imgH = 780

  ctx.fillStyle = '#F1F5F9'
  ctx.beginPath()
  ctx.roundRect(imgX, imgY, imgW, imgH, 24)
  ctx.fill()

  if (props.imageUrl) {
    const img = await loadImageForCanvas(props.imageUrl)
    if (img) {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(imgX, imgY, imgW, imgH, 24)
      ctx.clip()
      const scale = Math.max(imgW / img.width, imgH / img.height)
      const dw = img.width * scale
      const dh = img.height * scale
      ctx.drawImage(img, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh)
      ctx.restore()
    }
  }

  // Details inside card
  let textY = imgY + imgH + 86
  if (props.subtitle) {
    ctx.fillStyle = '#047857'
    ctx.font = '700 34px Inter, Arial, sans-serif'
    ctx.fillText(props.subtitle.slice(0, 44), imgX, textY)
    textY += 64
  }

  ctx.fillStyle = '#0F172A'
  ctx.font = '800 54px Inter, Arial, sans-serif'
  textY = wrapText(ctx, props.title, imgX, textY, imgW, 68, 3)

  if (props.priceText) {
    textY += 22
    ctx.fillStyle = '#059669'
    ctx.font = '800 68px Inter, Arial, sans-serif'
    ctx.fillText(props.priceText, imgX, textY)
  }

  // Escrow pill at bottom of card
  ctx.fillStyle = '#ECFDF5'
  ctx.beginPath()
  ctx.roundRect(imgX, cardY + cardH - 130, imgW, 86, 20)
  ctx.fill()
  ctx.fillStyle = '#065F46'
  ctx.font = '700 30px Inter, Arial, sans-serif'
  ctx.fillText('Pay safely with Mobile Money · Escrow protected', imgX + 28, cardY + cardH - 76)

  // Footer link CTA
  ctx.fillStyle = '#0F172A'
  ctx.font = '700 34px Inter, Arial, sans-serif'
  ctx.fillText('Order now on DoorStep:', 72, 1730)
  ctx.fillStyle = '#047857'
  ctx.font = '600 30px Inter, Arial, sans-serif'
  ctx.fillText(fullUrl.replace(/^https?:\/\//, ''), 72, 1785)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  )
  if (!blob) throw new Error('Could not generate image')
  return blob
}

export function ShareStatus(props: ShareStatusProps) {
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [showFallback, setShowFallback] = useState(false)

  function targetUrl() {
    return new URL(props.path, window.location.origin).toString()
  }

  async function shareToStatus() {
    setBusy(true)
    setStatusMsg('')
    const url = targetUrl()
    try {
      const blob = await renderStatusPoster(props, url)
      const file = new File([blob], 'doorstep-status.png', { type: 'image/png' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: props.title,
          text: `${props.title}${props.priceText ? ` — ${props.priceText}` : ''} on DoorStep: ${url}`,
          files: [file],
        })
        setStatusMsg('Choose WhatsApp, then My Status to post.')
      } else if (navigator.share) {
        await navigator.share({
          title: props.title,
          text: `${props.title}${props.priceText ? ` — ${props.priceText}` : ''}`,
          url,
        })
        setShowFallback(true)
        setStatusMsg('Link shared. You can also download the 1080×1920 Status image below.')
      } else {
        setShowFallback(true)
        setStatusMsg('Use Download image or Copy link below to post on WhatsApp Status.')
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setBusy(false)
        return
      }
      setShowFallback(true)
      setStatusMsg('Use Download image or Copy link below.')
    } finally {
      setBusy(false)
    }
  }

  async function downloadImage() {
    setBusy(true)
    try {
      const blob = await renderStatusPoster(props, targetUrl())
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = objectUrl
      a.download = 'doorstep-whatsapp-status.png'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(objectUrl)
      setStatusMsg('Image downloaded. Open WhatsApp → Status to upload it.')
    } catch {
      setStatusMsg('Could not download image.')
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(targetUrl())
      setStatusMsg('Link copied!')
    } catch {
      setStatusMsg(targetUrl())
    }
  }

  return (
    <div className="form" style={{ gap: 8 }}>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="secondary" disabled={busy} onClick={shareToStatus}>
          {busy ? 'Preparing image…' : props.buttonLabel || 'Share to WhatsApp Status'}
        </button>
        <button
          type="button"
          className="small-link"
          onClick={() => setShowFallback((v) => !v)}
        >
          {showFallback ? 'Hide options' : 'Download / Copy link'}
        </button>
      </div>

      {showFallback && (
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="secondary" disabled={busy} onClick={downloadImage}>
            Download 1080×1920 image
          </button>
          <button type="button" className="secondary" onClick={copyLink}>
            Copy link
          </button>
        </div>
      )}

      {statusMsg && (
        <small role="status" style={{ color: 'var(--ds-primary-dark)', fontWeight: 600 }}>
          {statusMsg}
        </small>
      )}
    </div>
  )
}
