'use server'

import { redirect, notFound } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'node:crypto'
import { currentUser } from '@/lib/data'
import { marketplaceEnabled, marketplaceTestPayments } from '@/lib/marketplace/config'

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()
function integer(form: FormData, name: string, min = 0, max = 1_000_000_000) {
  const value = Number(text(form,name))
  if (!text(form,name) || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error('Enter a valid '+name.replaceAll('_',' ')+'.')
  }
  return value
}
function identifier(form: FormData, name: string) {
  const value = text(form,name)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error('Choose a valid '+name.replaceAll('_',' ')+'.')
  }
  return value
}
function tiers(form: FormData) {
  const lines = text(form,'tiers').split('\n').map(line => line.trim()).filter(Boolean)
  if (lines.length > 20) throw new Error('Use at most 20 price breaks.')
  const seen = new Set<number>()
  return lines.map(line => {
    const [quantity,price,...extra] = line.split(',').map(value => Number(value.trim()))
    if (extra.length || !Number.isSafeInteger(quantity) || quantity < 2 || quantity > 1_000_000 ||
        !Number.isSafeInteger(price) || price < 1 || price > 1_000_000_000 || seen.has(quantity)) {
      throw new Error('Enter each price break as quantity,price on a separate line.')
    }
    seen.add(quantity)
    return { min_packs: quantity, price_mwk: price }
  })
}

export async function marketAction(form: FormData) {
  if (!marketplaceEnabled()) notFound()
  const { db, user } = await currentUser()
  if (!user) redirect('/auth')
  const action = text(form,'action')
  let destination = '/marketplace'
  let failure = ''
  try {
    let result: { data: unknown; error: { message: string } | null } | undefined
    if (action === 'createOffer') {
      destination = '/marketplace/manage'
      const photos: string[] = []
      for (let index=0; index<4; index++) {
        const file = form.get('photo_'+index)
        if (!(file instanceof File) || !file.size) continue
        if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 150000) {
          throw new Error('Choose a JPEG, PNG or WebP photo under 150 KB.')
        }
        const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
        const path = user.id+'/'+randomUUID()+'.'+extension
        const uploaded = await db.storage.from('product-photos').upload(path,file,{ contentType:file.type })
        if (uploaded.error) throw uploaded.error
        photos.push(db.storage.from('product-photos').getPublicUrl(path).data.publicUrl)
      }
      result = await db.rpc('market_create_offer',{
        p_shop:identifier(form,'shop'),p_sku:text(form,'sku') ? identifier(form,'sku') : null,
        p_title:text(form,'title'),p_base_unit:text(form,'base_unit'),p_description:text(form,'description'),
        p_photo:photos[0] || null,p_photos:photos,p_pack_unit:text(form,'pack_unit'),p_units:integer(form,'units',1,1_000_000),
        p_min:integer(form,'minimum',1,1_000_000),p_price:integer(form,'price',1),
        p_opening_packs:integer(form,'opening',0,1_000_000),p_tiers:tiers(form),
        p_key:identifier(form,'key'),p_delivery:integer(form,'delivery')
      })
    } else if (action === 'updateOffer') {
      destination = '/marketplace/manage'
      result = await db.rpc('market_update_offer',{p_offer:identifier(form,'offer'),p_price:integer(form,'price',1),
        p_min:integer(form,'minimum',1,1_000_000),p_tiers:tiers(form),p_active:form.get('active') === 'on',
        p_delivery:integer(form,'delivery')})
    } else if (action === 'adjustStock') {
      destination = '/marketplace/manage'
      const amount = integer(form,'amount',1)
      result = await db.rpc('market_adjust_supplier_stock',{p_offer:identifier(form,'offer'),
        p_units:text(form,'direction') === 'remove' ? -amount : amount,p_reason:text(form,'reason'),p_key:identifier(form,'key')})
    } else if (action === 'purchase') {
      result = await db.rpc('market_place_purchase',{p_buyer_shop:identifier(form,'shop'),p_offer:identifier(form,'offer'),
        p_packs:integer(form,'packs',1,1_000_000),p_key:identifier(form,'key'),
        p_expected_price:integer(form,'expected_price',1),p_expected_delivery:integer(form,'expected_delivery')})
      if (!result.error) destination = '/marketplace/purchases/'+String(result.data)
    } else if (['payment','dispatch','receive','cancelPurchase'].includes(action)) {
      const purchase = identifier(form,'purchase')
      destination = '/marketplace/purchases/'+purchase
      if (action === 'payment') {
        if (!marketplaceTestPayments()) throw new Error('Test payments are disabled.')
        result = await db.rpc('market_purchase_payment',{p_purchase:purchase,p_kind:text(form,'kind'),
          p_amount:integer(form,'amount'),p_reference:'Development simulation',p_key:identifier(form,'key')})
      } else if (action === 'dispatch') {
        result = await db.rpc('market_dispatch',{p_purchase:purchase,p_packs:integer(form,'packs',1,1_000_000),
          p_key:identifier(form,'key'),p_carrier:text(form,'carrier'),p_tracking:text(form,'tracking')})
      } else if (action === 'receive') {
        result = await db.rpc('market_receive',{p_shipment:identifier(form,'shipment'),p_accepted:integer(form,'accepted'),
          p_damaged:integer(form,'damaged'),p_key:identifier(form,'key')})
      } else result = await db.rpc('market_cancel_purchase',{p_purchase:purchase})
    } else if (action === 'deliveryFee') {
      destination = '/marketplace/stock?shop='+identifier(form,'shop')
      result = await db.rpc('market_set_delivery_fee',{p_shop:identifier(form,'shop'),p_fee:integer(form,'delivery')})
    } else if (action === 'addListing' || action === 'retailPrice') {
      destination = '/marketplace/stock'
      result = action === 'addListing'
        ? await db.rpc('market_add_listing',{p_shop:identifier(form,'shop'),p_sku:identifier(form,'sku'),p_price:integer(form,'price',1)})
        : await db.rpc('market_set_retail_price',{p_product:identifier(form,'product'),p_price:integer(form,'price',1)})
    } else if (['fulfilSale','cancelSale','salePayment','returnSale','advanceSale'].includes(action)) {
      const order = identifier(form,'order')
      destination = '/orders/'+order
      if (action === 'fulfilSale') result = await db.rpc('market_fulfil_sale',{p_order:order,p_carrier:text(form,'carrier'),p_tracking:text(form,'tracking')})
      else if (action === 'cancelSale') result = await db.rpc('market_cancel_sale',{p_order:order})
      else if (action === 'advanceSale') {
        const stage = text(form,'stage')
        if (stage !== 'arrived' && stage !== 'received') throw new Error('Invalid delivery stage.')
        result = await db.rpc('market_advance_sale',{p_order:order,p_stage:stage})
      }
      else if (action === 'salePayment') {
        if (!marketplaceTestPayments()) throw new Error('Test payments are disabled.')
        result = await db.rpc('market_sale_payment',{p_order:order,p_kind:text(form,'kind'),p_amount:integer(form,'amount'),
          p_reference:'Development simulation',p_key:identifier(form,'key')})
      } else result = await db.rpc('market_return_sale',{p_item:identifier(form,'item'),p_units:integer(form,'units',1),
        p_sellable:integer(form,'sellable'),p_reason:text(form,'reason'),p_key:identifier(form,'key')})
    } else if (action === 'paychanguPurchase' || action === 'paychanguSale') {
      // Stage D uses local mock payments only. This branch remains explicitly
      // disabled even if an unrelated integration secret is present.
      throw new Error('External payment provider calls are disabled for Stage D.')
    } else throw new Error('Unknown marketplace action.')
    if (result?.error) throw result.error
  } catch (error) {
    failure = typeof error === 'object' && error && 'message' in error ? String(error.message) : 'The request could not be completed.'
  }
  if (failure) redirect(destination+(destination.includes('?') ? '&' : '?')+'error='+encodeURIComponent(failure))
  revalidatePath('/', 'layout')
  redirect(destination)
}
