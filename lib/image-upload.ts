'use client'

import { createClient } from '@/lib/supabase/browser'

/**
 * Compresses an image file in the browser to WebP (max 1200px) to save mobile data.
 */
export async function compressToWebP(
  file: File,
  maxDimension = 1200,
  quality = 0.8
): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Could not process image.')
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality)
  )
  if (!blob) throw new Error('Could not compress image to WebP.')
  return blob
}

export async function uploadCompressedImage(
  file: File,
  bucket: 'product-photos' | 'shop-media',
  userId: string,
  maxDimension = 1200
): Promise<string> {
  const webp = await compressToWebP(file, maxDimension, 0.8)
  const path = `${userId}/${crypto.randomUUID()}.webp`
  const supabase = createClient()
  const { error } = await supabase.storage.from(bucket).upload(path, webp, {
    contentType: 'image/webp',
    upsert: false,
  })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}
