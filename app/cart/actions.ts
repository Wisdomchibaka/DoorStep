'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

async function getOrCreateCartId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<string | null> {
  const { data: existing } = await supabase
    .from('carts')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (existing) return existing.id

  const { data: created, error } = await supabase
    .from('carts')
    .insert({ user_id: userId })
    .select('id')
    .single()

  if (error || !created) return null
  return created.id
}

export async function addToCartAction(productId: string, qty = 1) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Please sign in first.' }

  const safeQty = Math.max(1, Math.min(100, Math.round(qty)))
  const { data: product } = await supabase
    .from('public_products')
    .select('id, available_stock')
    .eq('id', productId)
    .maybeSingle()

  if (!product) return { error: 'This product is no longer available.' }
  if (product.available_stock < 1) return { error: 'Out of stock.' }

  const cartId = await getOrCreateCartId(supabase, user.id)
  if (!cartId) return { error: 'Could not open your cart.' }

  const { data: existing } = await supabase
    .from('cart_items')
    .select('id, qty')
    .eq('cart_id', cartId)
    .eq('product_id', productId)
    .maybeSingle()

  const nextQty = Math.min(product.available_stock, (existing?.qty || 0) + safeQty)
  if (nextQty < 1) return { error: 'Not enough stock.' }

  if (existing) {
    const { error } = await supabase
      .from('cart_items')
      .update({ qty: nextQty })
      .eq('id', existing.id)
    if (error) return { error: 'Could not update cart.' }
  } else {
    const { error } = await supabase.from('cart_items').insert({
      cart_id: cartId,
      user_id: user.id,
      product_id: productId,
      qty: nextQty,
    })
    if (error) return { error: 'Could not add to cart.' }
  }

  revalidatePath('/cart')
  return { ok: true }
}

export async function setCartItemQtyAction(productId: string, qty: number) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in.' }

  if (qty <= 0) {
    await supabase
      .from('cart_items')
      .delete()
      .eq('user_id', user.id)
      .eq('product_id', productId)
    revalidatePath('/cart')
    return { ok: true }
  }

  const { data: product } = await supabase
    .from('public_products')
    .select('available_stock')
    .eq('id', productId)
    .maybeSingle()

  const maxStock = product?.available_stock ?? 0
  if (maxStock < 1) {
    await supabase
      .from('cart_items')
      .delete()
      .eq('user_id', user.id)
      .eq('product_id', productId)
    revalidatePath('/cart')
    return { error: 'Item is now out of stock.' }
  }

  const safeQty = Math.max(1, Math.min(maxStock, Math.round(qty)))
  await supabase
    .from('cart_items')
    .update({ qty: safeQty })
    .eq('user_id', user.id)
    .eq('product_id', productId)

  revalidatePath('/cart')
  return { ok: true }
}

export async function mergeGuestCartAction(items: Array<{ productId: string; qty: number }>) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !Array.isArray(items) || items.length === 0) return { ok: true }

  const cartId = await getOrCreateCartId(supabase, user.id)
  if (!cartId) return { ok: false }

  for (const item of items.slice(0, 50)) {
    if (!item.productId || !Number.isInteger(item.qty) || item.qty < 1) continue
    await addToCartAction(item.productId, item.qty)
  }
  revalidatePath('/cart')
  return { ok: true }
}
