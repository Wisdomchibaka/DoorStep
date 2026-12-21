'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/src/types/database'
import { placeMarketplaceSale } from '@/lib/marketplace/checkout'

type Enums = Database['public']['Enums']

const value = (f: FormData, k: string) => String(f.get(k) || '').trim()
const uuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
function number(f: FormData, k: string) {
  const n = Number(value(f,k))
  if (!Number.isSafeInteger(n) || n < 1 || n > 1000000000) throw new Error('Enter a valid '+k+'.')
  return n
}
async function uploadPhoto(db: Awaited<ReturnType<typeof createClient>>, form: FormData, userId: string, bucket: string, field = 'photo', uploadedPaths?: string[]) {
  const file = form.get(field)
  if (!(file instanceof File) || !file.size) return null
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 150000)
    throw new Error('Use a JPEG, PNG or WebP photo under 150 KB.')
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
  const path = userId+'/'+crypto.randomUUID()+'.'+extension
  const { error } = await db.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false})
  if (error) throw error
  uploadedPaths?.push(path)
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl
}
export async function perform(form: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth')
  const action = value(form,'action')
  let destination = '/me'
  let failure = ''
  let cleanupProductId = ''
  const cleanupPhotoPaths: string[] = []
  try {
    const id = value(form,'id')
    if (id && !uuid(id)) throw new Error('Invalid record.')
    if (action === 'save' || action === 'unsave' || action === 'follow' || action === 'unfollow') {
      const following = action.includes('follow')
      if (!id) throw new Error('Missing item.')
      const result = following
        ? action.startsWith('un')
          ? await supabase.from('follows').delete().eq('user_id',user.id).eq('shop_id',id)
          : await supabase.from('follows').insert({user_id:user.id,shop_id:id})
        : action.startsWith('un')
          ? await supabase.from('saved_items').delete().eq('user_id',user.id).eq('product_id',id)
          : await supabase.from('saved_items').insert({user_id:user.id,product_id:id})
      if (result.error && result.error.code !== '23505') throw result.error
      destination = value(form,'returnTo') === 'shop' ? '/shop' : following ? '/shops/'+id : '/products/'+id
    } else if (action === 'cart') {
      if (!id) throw new Error('Missing product.')
      const qty = number(form,'quantity')
      const variantId = value(form,'variant_id')
      const listingId = value(form,'listing_id')
      if (variantId && !uuid(variantId)) throw new Error('Choose a valid product option.')
      if (listingId && !uuid(listingId)) throw new Error('Choose a valid shop listing.')
      if (listingId) {
        if (variantId) throw new Error('Product options are not available for this shop listing yet.')
        const { data: listing, error: listingError } = await supabase.from('stage_d_retail_listings')
          .select('listing_id,product_id,stock,min_order_qty').eq('listing_id',listingId).maybeSingle()
        if (listingError || !listing || listing.product_id !== id) throw new Error('This shop listing is no longer available.')
        const minimum = listing.min_order_qty || 1
        if (qty < minimum) throw new Error('The minimum order is '+minimum+'.')
        if (qty > listing.stock) throw new Error('There is not enough stock for that listing.')
        const { data: existing, error: readError } = await supabase.from('cart_items')
          .select('id,qty').eq('user_id',user.id).eq('market_listing_id',listingId).is('variant_id',null).maybeSingle()
        if (readError) throw readError
        if (existing && existing.qty+qty > listing.stock) throw new Error('There is not enough stock for that listing in your bag.')
        const result = existing
          ? await supabase.from('cart_items').update({qty:existing.qty+qty}).eq('id',existing.id)
          : await supabase.from('cart_items').insert({user_id:user.id,product_id:id,market_listing_id:listingId,variant_id:null,qty})
        if (result.error) throw result.error
        const returnTo = value(form,'returnTo')
        destination = /^\/products\/[0-9a-f-]{36}(\?listing=[0-9a-f-]{36})?$/i.test(returnTo) ? returnTo : '/cart'
      } else {
      const [{ data: product, error: productError },{ data: variants, error: variantsError }] = await Promise.all([
        supabase.from('products').select('id,stock,min_order_qty,unit').eq('id',id).eq('status','active').eq('resale_paused',false).maybeSingle(),
        supabase.from('product_variants').select('id,stock').eq('product_id',id)
      ])
      if (productError || variantsError || !product) throw new Error('This product is no longer available.')
      if (qty < product.min_order_qty) throw new Error('The minimum order is '+product.min_order_qty+' '+product.unit+'.')
      if (variantId) {
        const variant = variants?.find(row => row.id === variantId)
        if (!variant) throw new Error('This product option is no longer available.')
        if (variant.stock < qty) throw new Error('There is not enough stock for that option.')
      } else {
        if (variants?.length) throw new Error('Choose a product option before adding it to your bag.')
        if (product.stock < qty) throw new Error('There is not enough stock for that product.')
      }
      let existingQuery = supabase.from('cart_items').select('id,qty').eq('user_id',user.id).eq('product_id',id)
      existingQuery = variantId ? existingQuery.eq('variant_id',variantId) : existingQuery.is('variant_id',null)
      const { data: existing, error: readError } = await existingQuery.maybeSingle()
      if (readError) throw readError
      const stockAvailable = variantId ? variants?.find(row => row.id === variantId)?.stock : product.stock
      if (stockAvailable === undefined || existing && existing.qty+qty > stockAvailable) throw new Error('There is not enough stock for that option in your bag.')
      const result = existing
        ? await supabase.from('cart_items').update({qty: existing.qty+qty}).eq('id',existing.id)
        : await supabase.from('cart_items').insert({user_id:user.id,product_id:id,variant_id:variantId || null,qty})
      if (result.error) throw result.error
      const returnTo = value(form,'returnTo')
      destination = /^\/products\/[0-9a-f-]{36}$/i.test(returnTo) ? returnTo : '/cart'
      }
    } else if (action === 'removeCart') {
      const { error } = await supabase.from('cart_items').delete().eq('id',id).eq('user_id',user.id)
      if (error) throw error
      destination = '/cart'
    } else if (action === 'order') {
      const key = value(form,'key')
      if (!uuid(key)) throw new Error('Invalid checkout key.')
      const handled = await placeMarketplaceSale(supabase,user.id,id,value(form,'address'),key,Number(value(form,'expected_total')))
      if (!handled) {
        const { error } = await supabase.rpc('place_order',{p_shop:id,p_address:{address:value(form,'address')},p_method:'pay_on_delivery',p_key:key})
        if (error) throw error
      }
      destination = '/orders'
    } else if (action === 'book') {
      const { data: job, error } = await supabase.rpc('book_listing',{p_listing:id,p_qty:number(form,'quantity')})
      if (error) throw error
      destination = job ? '/jobs/'+job : '/orders'
    } else if (action === 'acceptRequest') {
      const vehicle = value(form,'vehicle')
      if (!uuid(vehicle)) throw new Error('Select a vehicle.')
      const { data: job, error } = await supabase.rpc('accept_request',{p_request:id,p_vehicle:vehicle})
      if (error) throw error
      destination = job ? '/jobs/'+job : '/orders'
    } else if (action === 'offerRide') {
      const vehicle = value(form,'vehicle')
      const amount = number(form,'amount')
      if (!uuid(vehicle)) throw new Error('Select a vehicle.')
      const { error } = await supabase.rpc('offer_ride',{p_request:id,p_vehicle:vehicle,p_amount:amount,p_message:value(form,'message')})
      if (error) throw error
      destination = '/travel?tab=requests'
    } else if (action === 'acceptRideOffer') {
      const { data: job, error } = await supabase.rpc('accept_ride_offer',{p_offer:id})
      if (error) throw error
      destination = job ? '/jobs/'+job : '/travel'
    } else if (action === 'counterRideOffer') {
      const amount = number(form,'amount')
      const { error } = await supabase.rpc('counter_ride_offer',{p_offer:id,p_amount:amount,p_message:value(form,'message')})
      if (error) throw error
      destination = '/travel?tab=requests'
    } else if (action === 'startJob' || action === 'completeJob') {
      const { error } = action === 'startJob'
        ? await supabase.rpc('start_job',{p_job:id})
        : await supabase.rpc('complete_job',{p_job:id})
      if (error) throw error
      destination = '/jobs/'+id
    } else if (action === 'reviewJob') {
      const rating = number(form,'rating')
      if (rating > 5) throw new Error('Rating must be between 1 and 5.')
      const { error } = await supabase.rpc('submit_review',{p_job:id,p_rating:rating,p_tags:[],p_comment:value(form,'comment')})
      if (error) throw error
      destination = '/jobs/'+id
    } else if (action === 'replyReview') {
      const job = value(form,'job')
      if (!uuid(job)) throw new Error('Invalid booking.')
      const { error } = await supabase.rpc('reply_review',{p_review:id,p_reply:value(form,'reply')})
      if (error) throw error
      destination = '/jobs/'+job
    } else if (action === 'advance') {
      const stage = value(form,'stage')
      if (!['packed','arrived','received'].includes(stage)) throw new Error('Invalid order stage.')
      const { error } = await supabase.rpc('advance_order',{p_order:id,p_stage:stage as Enums['order_stage']})
      if (error) throw error
      destination = '/orders/'+id
    } else if (action === 'supplierDecision') {
      const decision = value(form,'decision')
      if (!['accept','reject'].includes(decision)) throw new Error('Choose whether to accept or reject the wholesale order.')
      const { error } = await supabase.rpc('respond_to_supplier_order',{p_order:id,p_accept:decision === 'accept'})
      if (error) throw error
      destination = '/orders/'+id
    } else if (action === 'publishResale') {
      const shop = value(form,'shop')
      if (!uuid(shop)) throw new Error('Select your shop.')
      const { error } = await supabase.rpc('publish_resale_listing',{p_product:id})
      if (error) throw error
      destination = '/products/'+id
    } else if (action === 'shipment') {
      const file = form.get('receipt')
      if (!(file instanceof File) || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size < 1 || file.size > 150000)
        throw new Error('Upload a JPEG, PNG or WebP receipt under 150 KB.')
      const amount = Number(value(form,'amount'))
      if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid delivery fee.')
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
      const path = user.id+'/'+crypto.randomUUID()+'.'+extension
      const upload = await supabase.storage.from('receipts').upload(path,file,{contentType:file.type,upsert:false})
      if (upload.error) throw upload.error
      const { error } = await supabase.rpc('submit_shipment',{p_order:id,p_courier:value(form,'courier'),p_tracking:value(form,'tracking'),p_path:path,p_amount:amount})
      if (error) throw error
      destination = '/orders/'+id
    } else if (action === 'assign') {
      const checker = value(form,'checker')
      if (!uuid(checker)) throw new Error('Enter a valid checker ID.')
      const { error } = await supabase.rpc('assign_checker',{p_shipment:id,p_checker:checker})
      if (error) throw error
      destination = value(form,'order') && uuid(value(form,'order')) ? '/orders/'+value(form,'order') : '/orders'
    } else if (action === 'reviewShipment') {
      const amount = Number(value(form,'amount'))
      if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid delivery fee.')
      const { error } = await supabase.rpc('review_shipment',{p_shipment:id,p_approve:value(form,'decision') === 'approve',p_amount:amount,p_notes:value(form,'notes')})
      if (error) throw error
      destination = value(form,'order') && uuid(value(form,'order')) ? '/orders/'+value(form,'order') : '/orders'
    } else if (action === 'shop' || action === 'updateShop') {
      const name = value(form,'name')
      if (!name || !value(form,'location')) throw new Error('Enter a shop name and location.')
      if (name.length > 120) throw new Error('Shop names must be at most 120 characters.')
      if (action === 'updateShop') {
        if (!id) throw new Error('Missing shop.')
        const { data: owned, error } = await supabase.from('shop_owner_details').select('id').eq('id',id).eq('owner_id',user.id).maybeSingle()
        if (error || !owned) throw new Error('You cannot edit this shop.')
      }
      const slugName = name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
      const slug = (slugName || 'shop')+'-'+crypto.randomUUID().slice(0,8)
      const logo = await uploadPhoto(supabase,form,user.id,'shop-media')
      const cover = await uploadPhoto(supabase,form,user.id,'shop-media','cover')
      const shopType = 'retail'
      const categories = [...new Set(value(form,'categories').split(',').map(category => category.trim()).filter(Boolean))]
      if (!categories.length) throw new Error('Add at least one shop category.')
      if (categories.length > 20 || categories.some(category => category.length > 60)) throw new Error('Use up to 20 categories, each 60 characters or fewer.')
      const phone = value(form,'phone')
      let whatsapp = value(form,'whatsapp')
      if (!whatsapp) {
        const { data: profile } = await supabase.from('profiles').select('phone_whatsapp').eq('id',user.id).maybeSingle()
        whatsapp = String(profile?.phone_whatsapp || '').trim()
      }
      const email = value(form,'email').toLowerCase()
      if (!whatsapp) throw new Error('Add a WhatsApp number so customers can contact your shop.')
      if (phone && !/^\+?[0-9 ()-]{7,32}$/.test(phone)) throw new Error('Enter a valid phone number.')
      if (whatsapp && !/^\+?[0-9 ()-]{7,32}$/.test(whatsapp)) throw new Error('Enter a valid WhatsApp number.')
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.')
      const details = {
        name, location:value(form,'location'), story:value(form,'description'), tagline:value(form,'tagline'),
        shop_type:shopType, phone:phone || null, whatsapp:whatsapp || null, email:email || null,
        show_phone:value(form,'show_phone') === 'on', show_whatsapp:true,
        show_email:value(form,'show_email') === 'on', sourcing_note:value(form,'sourcing_note')
      }
      const result = action === 'updateShop'
        ? await supabase.from('shops').update({ ...details, ...(logo ? {logo_url:logo} : {}), ...(cover ? {cover_url:cover} : {}) }).eq('id',id).select('id').single()
        : await supabase.from('shops').insert({owner_id:user.id,slug,...details,logo_url:logo,cover_url:cover}).select('id').single()
      const { data: shop, error } = result
      if (error || !shop) {
        if (error?.code === '42501') throw new Error('Your shop could not be saved. Please sign in again and retry.')
        throw error || new Error('Could not publish your shop.')
      }
      const categoryRows = categories.map((category, sort_order) => ({shop_id:shop.id,name:category,sort_order}))
      const { error: categoriesError } = await supabase.from('categories').upsert(categoryRows,{onConflict:'shop_id,name',ignoreDuplicates:true})
      if (categoriesError) throw categoriesError
      const { error: publishError } = await supabase.rpc('publish_shop',{p_shop:shop.id})
      if (publishError) throw publishError
      destination = '/shops/'+shop.id
    } else if (action === 'categoryAdd') {
      const shop = value(form,'shop')
      const name = value(form,'name')
      if (!uuid(shop) || !name || name.length > 60) throw new Error('Enter a category name up to 60 characters.')
      const { error } = await supabase.from('categories').upsert({shop_id:shop,name},{onConflict:'shop_id,name',ignoreDuplicates:true})
      if (error) throw error
      destination = '/shops/'+shop+'#categories'
    } else if (action === 'categoryDelete') {
      const shop = value(form,'shop')
      if (!uuid(shop) || !id) throw new Error('Select a category.')
      const { error } = await supabase.from('categories').delete().eq('id',id).eq('shop_id',shop)
      if (error) throw new Error(error.code === '23503' ? 'Move the products in this category before deleting it.' : error.message)
      destination = '/shops/'+shop+'#categories'
    } else if (action === 'shopStatus') {
      const status = value(form,'status')
      if (!['paused','published'].includes(status)) throw new Error('Invalid shop status.')
      const { error } = await supabase.rpc('set_shop_status',{p_shop:id,p_status:status})
      if (error) throw error
      destination = '/shops/'+id
    } else if (action === 'resalePermission') {
      if (!uuid(id)) throw new Error('Select a valid product.')
      const enabled = value(form,'enabled') === 'true'
      const { data: product, error: readError } = await supabase.from('products').select('id,shop_id').eq('id',id).maybeSingle()
      if (readError || !product) throw new Error('Product not found.')
      const { data: shop } = await supabase.from('shop_owner_details').select('id,owner_id,shop_type').eq('id',product.shop_id).eq('owner_id',user.id).maybeSingle()
      if (!shop || shop.shop_type !== 'wholesale') throw new Error('Only your wholesale shop can change resale permission.')
      const { error } = await supabase.from('products').update({allow_resale:enabled}).eq('id',id).eq('shop_id',shop.id)
      if (error) throw error
      destination = '/shops/'+shop.id
    } else if (action === 'resale') {
      const sourceProduct = value(form,'source_product')
      const resellerShop = value(form,'shop')
      if (!uuid(sourceProduct) || !uuid(resellerShop)) throw new Error('Choose a wholesale product and one of your shops.')
      const price = number(form,'price')
      const stock = Number(value(form,'stock'))
      if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000000) throw new Error('Enter a valid resale stock quantity.')
      const fulfillment = value(form,'fulfillment')
      if (!['hold_stock','order_on_request'].includes(fulfillment)) throw new Error('Choose how you will fulfill orders.')
      const tiersMin = form.getAll('tier_min_qty').map(item => String(item).trim())
      const tiersPrice = form.getAll('tier_price').map(item => String(item).trim())
      const tiers = tiersMin.flatMap((min,index) => {
        const priceValue = tiersPrice[index] || ''
        if (!min && !priceValue) return []
        const min_qty = Number(min), price_mwk = Number(priceValue)
        if (!Number.isSafeInteger(min_qty) || min_qty <= 1 || min_qty > 1000000000 || !Number.isSafeInteger(price_mwk) || price_mwk < 1 || price_mwk > 1000000000)
          throw new Error('Enter complete valid resale bulk prices.')
        return [{min_qty,price_mwk}]
      })
      if (new Set(tiers.map(tier => tier.min_qty)).size !== tiers.length) throw new Error('Resale bulk quantities must be unique.')
      const sourceVariantIds = form.getAll('source_variant_id').map(item => String(item))
      const variantPrices = form.getAll('variant_price').map(item => Number(item))
      const variantStocks = form.getAll('variant_stock').map(item => Number(item))
      if (sourceVariantIds.length !== variantPrices.length || sourceVariantIds.length !== variantStocks.length || sourceVariantIds.length > 20)
        throw new Error('Enter a price and stock quantity for every product option.')
      const variants = sourceVariantIds.map((source_variant_id,index) => ({source_variant_id,price_mwk:variantPrices[index],stock:variantStocks[index]}))
      if (variants.some(v => !uuid(v.source_variant_id) || !Number.isSafeInteger(v.price_mwk) || v.price_mwk < 1 || v.price_mwk > 1000000000 || !Number.isSafeInteger(v.stock) || v.stock < 0 || v.stock > 1000000000))
        throw new Error('Enter valid prices and stock for every product option.')
      const { data: created, error } = await supabase.rpc('create_resale_listing',{
        p_source_product:sourceProduct,p_reseller_shop:resellerShop,p_price:price,p_stock:stock,
        p_fulfillment:fulfillment as Enums['resale_fulfillment_mode'],p_show_supplier:value(form,'show_supplier') === 'on',p_tiers:tiers,p_variants:variants
      })
      if (error || !created) throw error || new Error('Could not save your resale listing.')
      if (value(form,'publish') === 'true') {
        const { error: publishError } = await supabase.rpc('publish_resale_listing',{p_product:created})
        if (publishError) throw publishError
        destination = '/products/'+created
      } else destination = '/shops/'+resellerShop
    } else if (action === 'product') {
      const shop = value(form,'shop')
      if (!uuid(shop)) throw new Error('Select a shop.')
      const { data: ownedShop, error: shopError } = await supabase.from('shop_owner_details').select('id,shop_type').eq('id',shop).eq('owner_id',user.id).maybeSingle()
      if (shopError || !ownedShop) throw new Error('Choose one of your shops to publish this product.')
      const title = value(form,'title')
      if (!title || title.length > 180) throw new Error('Enter a product name up to 180 characters.')
      const description = value(form,'description')
      if (description.length > 3000) throw new Error('Product descriptions must be at most 3,000 characters.')
      const price = number(form,'price')
      const unit = value(form,'unit') || 'item'
      const minOrderQty = Number(value(form,'min_order_qty') || '1')
      const allowResale = value(form,'allow_resale') === 'on'
      const minResalePrice = value(form,'min_resale_price') ? Number(value(form,'min_resale_price')) : null
      if (!unit.trim() || unit.length > 40 || !Number.isSafeInteger(minOrderQty) || minOrderQty < 1 || minOrderQty > 1000000000)
        throw new Error('Enter a valid unit and minimum order quantity.')
      if (allowResale && ownedShop.shop_type !== 'wholesale') throw new Error('Only wholesale shops can offer products for resale.')
      if (minResalePrice !== null && (!Number.isSafeInteger(minResalePrice) || minResalePrice < 1 || minResalePrice > 1000000000))
        throw new Error('Enter a valid minimum resale price.')
      const rawStock = Number(value(form,'stock'))
      if (!Number.isSafeInteger(rawStock) || rawStock < 0 || rawStock > 1000000000) throw new Error('Enter a valid stock quantity.')
      const hasVariants = value(form,'has_variants') === 'true'
      const variantLabels = form.getAll('variant_label').map(item => String(item).trim())
      const variantPrices = form.getAll('variant_price').map(item => String(item).trim())
      const variantStocks = form.getAll('variant_stock').map(item => String(item).trim())
      const variants = variantLabels.map((label,index) => ({label,price_mwk:Number(variantPrices[index]),stock:Number(variantStocks[index])}))
      const tierMins = form.getAll('tier_min_qty').map(item => String(item).trim())
      const tierPrices = form.getAll('tier_price').map(item => String(item).trim())
      if (tierMins.length !== tierPrices.length || tierMins.length > 20) throw new Error('Add up to 20 complete bulk prices.')
      const tiers = tierMins.flatMap((min,index) => {
        const tierPrice = tierPrices[index]
        if (!min && !tierPrice) return []
        const min_qty = Number(min), price_mwk = Number(tierPrice)
        if (!Number.isSafeInteger(min_qty) || min_qty <= minOrderQty || min_qty > 1000000000 || !Number.isSafeInteger(price_mwk) || price_mwk < 1 || price_mwk > 1000000000)
          throw new Error('Bulk price quantities must exceed the minimum order and include a valid price.')
        return [{min_qty,price_mwk}]
      })
      if (new Set(tiers.map(tier => tier.min_qty)).size !== tiers.length) throw new Error('Bulk price quantities must be unique.')
      if (hasVariants && (variantLabels.length !== variantPrices.length || variantLabels.length !== variantStocks.length || !variants.length || variants.length > 20 || variants.some(variant => !variant.label || variant.label.length > 80 || !Number.isSafeInteger(variant.price_mwk) || variant.price_mwk < 1 || variant.price_mwk > 1000000000 || !Number.isSafeInteger(variant.stock) || variant.stock < 0 || variant.stock > 1000000000)))
        throw new Error('Add up to 20 complete options with a name, price and valid stock count.')
      if (hasVariants && new Set(variants.map(variant => variant.label.toLocaleLowerCase())).size !== variants.length) throw new Error('Option names must be unique.')
      if (!hasVariants && rawStock < 1) throw new Error('Enter at least one item in stock.')
      const categoryName = value(form,'category')
      if (categoryName.length > 60) throw new Error('Category names must be at most 60 characters.')
      let categoryId: string | null = null
      if (categoryName) {
        const { data: existing, error: categoryError } = await supabase.from('categories').select('id').eq('shop_id',shop).eq('name',categoryName).maybeSingle()
        if (categoryError) throw categoryError
        if (existing) categoryId = existing.id
        else {
          const { data: created, error } = await supabase.from('categories').insert({shop_id:shop,name:categoryName}).select('id').single()
          if (error || !created) throw error || new Error('Could not create category.')
          categoryId = created.id
        }
      }
      const photoFiles = Array.from({length:8},(_,index) => form.get('photo_'+index)).filter(file => file instanceof File && file.size > 0)
      if (photoFiles.length > 8) throw new Error('Add no more than eight product photos.')
      const { data: product, error } = await supabase.from('products').insert({shop_id:shop,category_id:categoryId,title,description,price_mwk:price,stock:rawStock,status:'draft',unit:unit.trim(),min_order_qty:minOrderQty,allow_resale:allowResale,min_resale_price_mwk:minResalePrice}).select('id').single()
      if (error || !product) throw error || new Error('Could not create product.')
      cleanupProductId = product.id
      const photos: {product_id:string;url:string;sort_order:number}[] = []
      for (let index=0; index<8; index++) {
        const url = await uploadPhoto(supabase,form,user.id,'product-photos','photo_'+index,cleanupPhotoPaths)
        if (url) photos.push({product_id:product.id,url,sort_order:photos.length})
      }
      if (photos.length) {
        const { error: photoError } = await supabase.from('product_photos').insert(photos)
        if (photoError) throw photoError
      }
      if (hasVariants) {
        const { error: variantError } = await supabase.from('product_variants').insert(variants.map(variant => ({product_id:product.id,...variant})))
        if (variantError) throw variantError
      }
      if (tiers.length) {
        const { error: tierError } = await supabase.from('product_price_tiers').insert(tiers.map(tier => ({product_id:product.id,...tier})))
        if (tierError) throw tierError
      }
      const { data: published, error: publishError } = await supabase.from('products').update({status:'active'}).eq('id',product.id).eq('shop_id',shop).select('id').single()
      if (publishError) throw publishError
      if (!published) throw new Error('Could not publish the product.')
      cleanupProductId = ''
      destination = '/products/'+product.id
    } else if (action === 'vehicle') {
      const type = value(form,'type')
      if (!['kabaza','car','minibus','truck_1t','truck_2t','truck_3t'].includes(type)) throw new Error('Invalid vehicle type.')
      const photo = await uploadPhoto(supabase,form,user.id,'vehicle-photos')
      const { data: vehicle, error } = await supabase.from('vehicles').insert({owner_id:user.id,vehicle_type:type as Enums['vehicle_type'],plate:value(form,'plate'),capacity:number(form,'capacity'),photo_url:photo}).select('id').single()
      if (error || !vehicle) throw error || new Error('Could not create vehicle.')
      const result = await supabase.from('listings').insert({vehicle_id:vehicle.id,vehicle_type:type as Enums['vehicle_type'],listing_mode:'standing_rank',origin_rank:value(form,'origin'),destination:value(form,'destination'),price_mwk:number(form,'price'),status:'active'})
      if (result.error) throw result.error
      destination = '/travel'
    } else if (action === 'request') {
      const type = value(form,'type')
      if (!['kabaza_ride','intercity_lift','parcel','cargo_1t','cargo_2t','cargo_3t'].includes(type)) throw new Error('Invalid request type.')
      const proposed = value(form,'price')
      const passengers = Number(value(form,'passengers') || '1')
      if (!Number.isSafeInteger(passengers) || passengers < 1 || passengers > 20) throw new Error('Enter a valid passenger count.')
      const proposedPrice = proposed ? Number(proposed) : null
      if (proposedPrice !== null && (!Number.isSafeInteger(proposedPrice) || proposedPrice < 1)) throw new Error('Enter a valid proposed price.')
      const { error } = await supabase.from('requests').insert({user_id:user.id,request_type:type as Enums['request_type'],origin:value(form,'origin'),destination:value(form,'destination'),needed_at:value(form,'needed'),details:value(form,'description'),offer_price_mwk:proposedPrice || 1,proposed_price_mwk:proposedPrice,passengers})
      if (error) throw error
      destination = type === 'parcel' ? '/travel?tab=parcels' : '/travel?tab=requests'
    } else if (action === 'profile') {
      const { error } = await supabase.from('profiles').update({full_name:value(form,'name'),home_area:value(form,'location')}).eq('id',user.id)
      if (error) throw error
    } else if (action === 'signout') {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      destination = '/auth'
    } else throw new Error('Unknown action.')
  } catch (error) {
    failure = typeof error === 'object' && error && 'message' in error ? String(error.message) : 'The request could not be completed.'
    if (cleanupProductId) {
      await supabase.from('products').delete().eq('id',cleanupProductId).eq('shop_id',value(form,'shop'))
      if (cleanupPhotoPaths.length) await supabase.storage.from('product-photos').remove(cleanupPhotoPaths)
    }
  }
  if (failure) {
    const back = value(form,'returnTo')
    const allowed = /^\/(create|cart|me|travel|move|resell|products\/[0-9a-f-]+|shops\/[0-9a-f-]+|vehicles\/[0-9a-f-]+|orders\/[0-9a-f-]+|jobs\/[0-9a-f-]+)(\?[^#]*)?$/i
    redirect((allowed.test(back) ? back : '/me')+(back.includes('?') && allowed.test(back) ? '&' : '?')+'error='+encodeURIComponent(failure))
  }
  revalidatePath('/', 'layout')
  redirect(destination)
}

export async function mergeGuestBag(entries: Array<{ productId: string, variantId?: string | null, listingId?: string | null, quantity: number }>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !Array.isArray(entries)) return false
  const valid = entries.slice(0,50).filter(entry => entry && uuid(entry.productId) && (!entry.variantId || uuid(entry.variantId))
    && (!entry.listingId || uuid(entry.listingId)) && Number.isSafeInteger(entry.quantity) && entry.quantity > 0)
  if (!valid.length) return false
  const legacyIds = [...new Set(valid.filter(entry => !entry.listingId).map(entry => entry.productId))]
  const [{ data: products, error: productsError },{ data: variants, error: variantsError }] = await Promise.all([
    legacyIds.length ? supabase.from('products').select('id,stock').in('id',legacyIds).eq('status','active') : Promise.resolve({data:[],error:null}),
    legacyIds.length ? supabase.from('product_variants').select('id,product_id,stock').in('product_id',legacyIds) : Promise.resolve({data:[],error:null})
  ])
  if (productsError || variantsError || !products || !variants) return false
  const productMap = new Map(products.map(product => [product.id,product]))
  for (const entry of valid) {
    const variantId = entry.variantId || null
    let stockAvailable: number | undefined
    let existingQuery = supabase.from('cart_items').select('id,qty').eq('user_id',user.id)
    if (entry.listingId) {
      if (variantId) continue
      const { data: listing, error } = await supabase.from('stage_d_retail_listings')
        .select('listing_id,product_id,stock').eq('listing_id',entry.listingId).maybeSingle()
      if (error) return false
      if (!listing || listing.product_id !== entry.productId) continue
      stockAvailable = listing.stock
      existingQuery = existingQuery.eq('market_listing_id',entry.listingId).is('variant_id',null)
    } else {
      const product = productMap.get(entry.productId)
      if (!product) continue
      const productVariants = variants.filter(variant => variant.product_id === entry.productId)
      if (variantId) {
        const variant = productVariants.find(row => row.id === variantId)
        if (!variant) continue
        stockAvailable = variant.stock
      } else if (productVariants.length) continue
      else stockAvailable = product.stock
      existingQuery = existingQuery.eq('product_id',entry.productId)
      existingQuery = variantId ? existingQuery.eq('variant_id',variantId) : existingQuery.is('variant_id',null)
    }
    const { data: existing, error: readError } = await existingQuery.maybeSingle()
    if (readError) return false
    const qty = Math.min(1000000000,entry.quantity)
    if (stockAvailable === undefined || qty > stockAvailable || existing && existing.qty+qty > stockAvailable) continue
    const result = existing
      ? await supabase.from('cart_items').update({qty:Math.min(1000000000,existing.qty+qty)}).eq('id',existing.id)
      : await supabase.from('cart_items').insert({user_id:user.id,product_id:entry.productId,market_listing_id:entry.listingId || null,variant_id:variantId,qty})
    if (result.error) return false
  }
  revalidatePath('/', 'layout')
  return true
}

export async function setBagQuantity(productId: string, quantity: number, variantId: string | null = null, listingId: string | null = null) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !uuid(productId) || (variantId && !uuid(variantId)) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000000) return
  if (listingId && (!uuid(listingId) || variantId)) return
  let query = supabase.from('cart_items').update({qty:quantity}).eq('user_id',user.id)
  if (listingId) query = query.eq('market_listing_id',listingId)
  else query = query.eq('product_id',productId)
  query = variantId ? query.eq('variant_id',variantId) : query.is('variant_id',null)
  const { error } = await query
  if (!error) revalidatePath('/', 'layout')
}

export async function removeBagItem(productId: string, variantId: string | null = null, listingId: string | null = null) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !uuid(productId) || (variantId && !uuid(variantId))) return
  if (listingId && (!uuid(listingId) || variantId)) return
  let query = supabase.from('cart_items').delete().eq('user_id',user.id)
  if (listingId) query = query.eq('market_listing_id',listingId)
  else query = query.eq('product_id',productId)
  query = variantId ? query.eq('variant_id',variantId) : query.is('variant_id',null)
  const { error } = await query
  if (!error) revalidatePath('/', 'layout')
}
