'use client'

import { useRef, useState, type ChangeEvent } from 'react'

const MAX_BYTES = 150_000

async function preparePhoto(file: File, maxDimension: number): Promise<File> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP photo.')
  }
  const image = await createImageBitmap(file)
  try {
    if (file.size <= MAX_BYTES && Math.max(image.width,image.height) <= maxDimension) return file
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Photo processing is unavailable in this browser.')
    let scale = Math.min(1, maxDimension / Math.max(image.width, image.height))
    for (let sizeAttempt = 0; sizeAttempt < 10; sizeAttempt++, scale *= 0.75) {
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.7, 0.55, 0.4]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
        if (blob && blob.size <= MAX_BYTES && ['image/webp', 'image/png', 'image/jpeg'].includes(blob.type)) {
          const extension = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/jpeg' ? 'jpg' : 'png'
          return new File([blob], file.name.replace(/\.[^.]*$/, '')+'.'+extension, { type: blob.type })
        }
      }
    }
    throw new Error('Could not resize this photo. Choose a smaller image.')
  } finally {
    image.close()
  }
}

export function PhotoInput({ name = 'photo', label = 'Photo (optional)', maxDimension = 1600 }: { name?: string, label?: string, maxDimension?: number }) {
  const [message, setMessage] = useState('')
  const generation = useRef(0)
  async function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    const current = ++generation.current
    input.setCustomValidity('')
    setMessage('')
    if (!file) return
    input.setCustomValidity('Preparing photo.')
    setMessage('Preparing photo…')
    try {
      const prepared = await preparePhoto(file,maxDimension)
      if (current !== generation.current) return
      if (prepared !== file) {
        const transfer = new DataTransfer()
        transfer.items.add(prepared)
        input.files = transfer.files
      }
      input.setCustomValidity('')
      setMessage('Photo ready.')
    } catch (error) {
      if (current !== generation.current) return
      const message = error instanceof Error ? error.message : 'Could not prepare this photo.'
      input.value = ''
      input.setCustomValidity('')
      setMessage(message+' The photo was removed.')
    }
  }
  return <label>{label}
    <input type="file" name={name} accept="image/jpeg,image/png,image/webp" onChange={change}/>
    <small aria-live="polite">{message || `Photos are resized to ${maxDimension}px and under 150 KB when needed.`}</small>
  </label>
}
