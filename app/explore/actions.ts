'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { uniqueSlug } from '@/lib/slug'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export async function postIndividualItemAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/explore/post')

  const title = String(formData.get('title') || '').trim().slice(0, 160)
  const price = Math.round(Number(formData.get('price_mwk') || 0))
  const stock = Math.max(1, Math.round(Number(formData.get('stock') || 1)))
  const unit = String(formData.get('unit') || 'item').trim().slice(0, 30) || 'item'
  const description = String(formData.get('description') || '').trim().slice(0, 2000)
  const campusId = String(formData.get('campus_id') || '').trim() || null
  const payoutProvider = String(formData.get('payout_provider') || 'Airtel Money').trim()
  const payoutNumber = String(formData.get('payout_number') || '').trim()
  const payoutAccountName = String(formData.get('payout_account_name') || '').trim()
  const imagesRaw = String(formData.get('product_images_json') || '[]')

  if (title.length < 2 || !Number.isFinite(price) || price < 1 || !payoutNumber || !payoutAccountName) {
    redirect('/explore/post?error=' + encodeURIComponent('Please enter item name, price, and payout details.'))
  }

  // Check if user already has a shop
  let { data: shop } = await supabase
    .from('shops')
    .select('id')
    .eq('owner_id', user.id)
    .maybeSingle()

  if (!shop) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle()

    const sellerName = (profile?.full_name || user.email?.split('@')[0] || 'Seller').slice(0, 70)
    const slug = uniqueSlug(sellerName, 'seller')

    const service = createServiceClient()
    const db = service || supabase

    const insertPayload: Record<string, unknown> = {
      owner_id: user.id,
      campus_id: campusId,
      name: sellerName,
      slug,
      tagline: 'Individual seller',
      payout_provider: payoutProvider,
      payout_number: payoutNumber,
      payout_account_name: payoutAccountName,
      status: 'active',
    }
    if (service) {
      insertPayload.approval_status = 'approved'
      insertPayload.published_at = new Date().toISOString()
    }

    const { data: createdShop, error: shopErr } = await db
      .from('shops')
      .insert(insertPayload)
      .select('id')
      .single()

    if (shopErr || !createdShop) {
      redirect('/explore/post?error=' + encodeURIComponent(shopErr?.message || 'Could not create seller listing.'))
    }
    shop = createdShop
  }

  const { data: product, error: prodErr } = await supabase
    .from('products')
    .insert({
      shop_id: shop.id,
      title,
      slug: uniqueSlug(title, 'item'),
      description,
      price_mwk: price,
      stock,
      unit,
      status: 'active',
    })
    .select('id, slug')
    .single()

  if (prodErr || !product) {
    redirect('/explore/post?error=' + encodeURIComponent(prodErr?.message || 'Could not post item.'))
  }

  try {
    const urls = (JSON.parse(imagesRaw) as string[])
      .filter((u) => typeof u === 'string' && u.startsWith('http'))
      .slice(0, 5)
    if (urls.length > 0) {
      await supabase.from('product_images').insert(
        urls.map((url, idx) => ({
          product_id: product.id,
          url,
          sort_order: idx,
        }))
      )
    }
  } catch {
    // ignore malformed image list
  }

  revalidatePath('/explore')
  revalidatePath('/')
  redirect(`/p/${product.slug}`)
}
