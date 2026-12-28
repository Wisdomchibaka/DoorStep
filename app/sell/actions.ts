'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { parseBulkCategories, toSlug, uniqueSlug } from '@/lib/slug'

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell')
  return { supabase, user }
}

async function getOwnedShop(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, shopId?: string) {
  let query = supabase.from('shops').select('id, owner_id, slug').eq('owner_id', userId)
  if (shopId) query = query.eq('id', shopId)
  const { data } = await query.order('created_at', { ascending: true }).limit(1).maybeSingle()
  return data
}

export async function createShopWithFirstProductAction(formData: FormData) {
  const { supabase, user } = await requireUser()

  const existing = await getOwnedShop(supabase, user.id)
  if (existing) {
    redirect('/sell')
  }

  const name = String(formData.get('shop_name') || '').trim()
  const rawSlug = String(formData.get('shop_slug') || '').trim()
  const campusId = String(formData.get('campus_id') || '').trim()
  const tagline = String(formData.get('tagline') || '').trim().slice(0, 140)
  const story = String(formData.get('story') || '').trim().slice(0, 1000)
  const logoUrl = String(formData.get('logo_url') || '').trim() || null
  const payoutProvider = String(formData.get('payout_provider') || '').trim()
  const payoutNumber = String(formData.get('payout_number') || '').trim()
  const payoutAccountName = String(formData.get('payout_account_name') || '').trim()
  const categoriesRaw = String(formData.get('categories_raw') || '')

  const productTitle = String(formData.get('product_title') || '').trim()
  const productPrice = Number(formData.get('product_price') || 0)
  const productStock = Number(formData.get('product_stock') || 0)
  const productUnit = String(formData.get('product_unit') || 'item').trim().slice(0, 30) || 'item'
  const productDescription = String(formData.get('product_description') || '').trim().slice(0, 2000)
  const productCategoryName = String(formData.get('product_category') || '').trim()
  const productImagesRaw = String(formData.get('product_images_json') || '[]')

  if (name.length < 2 || name.length > 80) {
    redirect('/sell/open?error=' + encodeURIComponent('Shop name must be 2 to 80 characters.'))
  }
  if (!campusId) {
    redirect('/sell/open?error=' + encodeURIComponent('Please choose your campus.'))
  }
  if (!payoutProvider || !payoutNumber || !payoutAccountName) {
    redirect('/sell/open?error=' + encodeURIComponent('Please enter your payout details.'))
  }
  if (productTitle.length < 2 || !Number.isInteger(productPrice) || productPrice < 1 || !Number.isInteger(productStock) || productStock < 0) {
    redirect('/sell/open?error=' + encodeURIComponent('Please check your first product details.'))
  }

  let shopSlug = toSlug(rawSlug || name, 'shop')
  const { data: slugCheck } = await supabase.from('shops').select('id').eq('slug', shopSlug).maybeSingle()
  if (slugCheck) shopSlug = uniqueSlug(name, 'shop')

  const { data: shop, error: shopError } = await supabase
    .from('shops')
    .insert({
      owner_id: user.id,
      campus_id: campusId,
      name,
      slug: shopSlug,
      tagline,
      story,
      logo_url: logoUrl,
      payout_provider: payoutProvider,
      payout_number: payoutNumber,
      payout_account_name: payoutAccountName,
      status: 'active',
    })
    .select('id')
    .single()

  if (shopError || !shop) {
    redirect('/sell/open?error=' + encodeURIComponent(shopError?.message || 'Could not create shop.'))
  }

  const categoryNames = parseBulkCategories(categoriesRaw)
  if (productCategoryName && !categoryNames.some((c) => c.toLowerCase() === productCategoryName.toLowerCase())) {
    categoryNames.unshift(productCategoryName)
  }

  let chosenCategoryId: string | null = null
  if (categoryNames.length > 0) {
    const { data: insertedCategories } = await supabase
      .from('categories')
      .insert(
        categoryNames.map((cat, idx) => ({
          shop_id: shop.id,
          name: cat,
          slug: toSlug(cat, `cat-${idx + 1}`),
          sort_order: idx,
        }))
      )
      .select('id, name')

    if (insertedCategories && productCategoryName) {
      chosenCategoryId =
        insertedCategories.find((c) => c.name.toLowerCase() === productCategoryName.toLowerCase())?.id ?? null
    }
  }

  const { data: product, error: prodError } = await supabase
    .from('products')
    .insert({
      shop_id: shop.id,
      category_id: chosenCategoryId,
      title: productTitle,
      slug: uniqueSlug(productTitle, 'item'),
      description: productDescription,
      price_mwk: productPrice,
      stock: productStock,
      unit: productUnit,
      status: 'active',
    })
    .select('id')
    .single()

  if (prodError || !product) {
    redirect('/sell?error=' + encodeURIComponent('Shop created, but first product failed. Add it in Products.'))
  }

  try {
    const urls = (JSON.parse(productImagesRaw) as string[]).filter((u) => typeof u === 'string' && u.startsWith('http')).slice(0, 5)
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
    // Ignore malformed image list
  }

  revalidatePath('/sell')
  redirect('/sell?created=1')
}

export async function updateShopSettingsAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shopId = String(formData.get('shop_id') || '')
  const shop = await getOwnedShop(supabase, user.id, shopId)
  if (!shop) redirect('/sell')

  const name = String(formData.get('name') || '').trim()
  const campusId = String(formData.get('campus_id') || '').trim() || null
  const tagline = String(formData.get('tagline') || '').trim().slice(0, 140)
  const story = String(formData.get('story') || '').trim().slice(0, 1000)
  const logoUrl = String(formData.get('logo_url') || '').trim() || null
  const payoutProvider = String(formData.get('payout_provider') || '').trim()
  const payoutNumber = String(formData.get('payout_number') || '').trim()
  const payoutAccountName = String(formData.get('payout_account_name') || '').trim()
  const lowStockThreshold = Math.max(0, Math.min(500, Number(formData.get('low_stock_threshold') || 5)))

  const { error } = await supabase
    .from('shops')
    .update({
      name,
      campus_id: campusId,
      tagline,
      story,
      logo_url: logoUrl,
      payout_provider: payoutProvider,
      payout_number: payoutNumber,
      payout_account_name: payoutAccountName,
      low_stock_threshold: Number.isFinite(lowStockThreshold) ? lowStockThreshold : 5,
    })
    .eq('id', shop.id)

  if (error) {
    redirect('/sell/settings?error=' + encodeURIComponent('Could not update shop settings.'))
  }

  revalidatePath('/sell')
  revalidatePath('/sell/settings')
  redirect('/sell/settings?saved=1')
}

export async function addBulkCategoriesAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell/open')

  const raw = String(formData.get('categories_raw') || '')
  const names = parseBulkCategories(raw)
  if (names.length === 0) {
    redirect('/sell/categories?error=' + encodeURIComponent('Enter at least one category name.'))
  }

  const { data: existing } = await supabase
    .from('categories')
    .select('name, sort_order')
    .eq('shop_id', shop.id)

  const existingSet = new Set((existing || []).map((c) => c.name.trim().toLowerCase()))
  const nextOrder = (existing || []).reduce((max, c) => Math.max(max, c.sort_order), -1) + 1
  const toInsert = names.filter((n) => !existingSet.has(n.toLowerCase()))

  if (toInsert.length > 0) {
    const { error } = await supabase.from('categories').insert(
      toInsert.map((name, idx) => ({
        shop_id: shop.id,
        name,
        slug: toSlug(name, `cat-${nextOrder + idx}`),
        sort_order: nextOrder + idx,
      }))
    )
    if (error) {
      redirect('/sell/categories?error=' + encodeURIComponent('Could not add categories.'))
    }
  }

  revalidatePath('/sell/categories')
  revalidatePath('/sell/products')
  redirect('/sell/categories?saved=1')
}

export async function renameCategoryAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell/open')

  const categoryId = String(formData.get('category_id') || '')
  const name = String(formData.get('name') || '').trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!categoryId || !name) {
    redirect('/sell/categories?error=' + encodeURIComponent('Category name cannot be empty.'))
  }

  const { error } = await supabase
    .from('categories')
    .update({ name, slug: toSlug(name, 'cat') })
    .eq('id', categoryId)
    .eq('shop_id', shop.id)

  if (error) {
    redirect('/sell/categories?error=' + encodeURIComponent('A category with that name already exists.'))
  }

  revalidatePath('/sell/categories')
  redirect('/sell/categories?saved=1')
}

export async function deleteCategoryAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell/open')

  const categoryId = String(formData.get('category_id') || '')
  await supabase.from('categories').delete().eq('id', categoryId).eq('shop_id', shop.id)

  revalidatePath('/sell/categories')
  revalidatePath('/sell/products')
  redirect('/sell/categories')
}

export async function saveProductAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell/open')

  const productId = String(formData.get('product_id') || '').trim()
  const title = String(formData.get('title') || '').trim().slice(0, 160)
  const categoryId = String(formData.get('category_id') || '').trim() || null
  const price = Math.round(Number(formData.get('price_mwk') || 0))
  const stock = Math.round(Number(formData.get('stock') || 0))
  const unit = String(formData.get('unit') || 'item').trim().slice(0, 30) || 'item'
  const description = String(formData.get('description') || '').trim().slice(0, 3000)
  const status = formData.get('status') === 'hidden' ? 'hidden' : 'active'
  const imagesRaw = String(formData.get('product_images_json') || '[]')

  if (title.length < 2 || !Number.isFinite(price) || price < 1 || !Number.isFinite(stock) || stock < 0) {
    redirect(
      (productId ? `/sell/products/${productId}` : '/sell/products/new') +
        '?error=' +
        encodeURIComponent('Please enter a valid title, whole MWK price, and stock.')
    )
  }

  let targetId = productId
  if (productId) {
    const { error } = await supabase
      .from('products')
      .update({
        title,
        category_id: categoryId,
        price_mwk: price,
        stock,
        unit,
        description,
        status,
      })
      .eq('id', productId)
      .eq('shop_id', shop.id)
      .is('deleted_at', null)

    if (error) {
      redirect(`/sell/products/${productId}?error=` + encodeURIComponent(error.message))
    }
  } else {
    const { data, error } = await supabase
      .from('products')
      .insert({
        shop_id: shop.id,
        category_id: categoryId,
        title,
        slug: uniqueSlug(title, 'item'),
        price_mwk: price,
        stock,
        unit,
        description,
        status,
      })
      .select('id')
      .single()

    if (error || !data) {
      redirect('/sell/products/new?error=' + encodeURIComponent(error?.message || 'Could not save product.'))
    }
    targetId = data.id
  }

  try {
    const urls = (JSON.parse(imagesRaw) as string[])
      .filter((u) => typeof u === 'string' && u.startsWith('http'))
      .slice(0, 5)
    await supabase.from('product_images').delete().eq('product_id', targetId)
    if (urls.length > 0) {
      await supabase.from('product_images').insert(
        urls.map((url, idx) => ({
          product_id: targetId,
          url,
          sort_order: idx,
        }))
      )
    }
  } catch {
    // Keep existing photos if JSON parse fails
  }

  revalidatePath('/sell')
  revalidatePath('/sell/products')
  redirect('/sell/products?saved=1')
}

export async function quickUpdatePriceAction(productId: string, newPrice: number) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) return { error: 'Shop not found.' }

  const price = Math.round(newPrice)
  if (!Number.isFinite(price) || price < 1) {
    return { error: 'Price must be at least MK1.' }
  }

  const { error } = await supabase
    .from('products')
    .update({ price_mwk: price })
    .eq('id', productId)
    .eq('shop_id', shop.id)
    .is('deleted_at', null)

  if (error) return { error: 'Could not update price.' }
  revalidatePath('/sell/products')
  return { ok: true, price }
}

export async function toggleProductVisibilityAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell')

  const productId = String(formData.get('product_id') || '')
  const nextStatus = formData.get('next_status') === 'hidden' ? 'hidden' : 'active'

  await supabase
    .from('products')
    .update({ status: nextStatus })
    .eq('id', productId)
    .eq('shop_id', shop.id)
    .is('deleted_at', null)

  revalidatePath('/sell/products')
  redirect('/sell/products')
}

export async function softDeleteProductAction(formData: FormData) {
  const { supabase, user } = await requireUser()
  const shop = await getOwnedShop(supabase, user.id)
  if (!shop) redirect('/sell')

  const productId = String(formData.get('product_id') || '')
  await supabase
    .from('products')
    .update({
      deleted_at: new Date().toISOString(),
      status: 'hidden',
    })
    .eq('id', productId)
    .eq('shop_id', shop.id)
    .is('deleted_at', null)

  revalidatePath('/sell')
  revalidatePath('/sell/products')
  redirect('/sell/products?deleted=1')
}
