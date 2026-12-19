'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

const value = (f: FormData, k: string) => String(f.get(k) || '').trim()
const uuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
function number(f: FormData, k: string) {
  const n = Number(value(f,k))
  if (!Number.isSafeInteger(n) || n < 1 || n > 1000000000) throw new Error('Enter a valid '+k+'.')
  return n
}
async function uploadPhoto(db: Awaited<ReturnType<typeof createClient>>, form: FormData, userId: string, bucket: string, field = 'photo') {
  const file = form.get(field)
  if (!(file instanceof File) || !file.size) return null
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 150000)
    throw new Error('Use a JPEG, PNG or WebP photo under 150 KB.')
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
  const path = userId+'/'+crypto.randomUUID()+'.'+extension
  const { error } = await db.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false})
  if (error) throw error
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl
}
export async function perform(form: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth')
  const action = value(form,'action')
  let destination = '/me'
  let failure = ''
  try {
    const id = value(form,'id')
    if (id && !uuid(id)) throw new Error('Invalid record.')
    if (action === 'save' || action === 'unsave' || action === 'follow' || action === 'unfollow') {
      const table = action.includes('follow') ? 'follows' : 'saved_items'
      const column = table === 'follows' ? 'shop_id' : 'product_id'
      if (!id) throw new Error('Missing item.')
      const result = action.startsWith('un')
        ? await supabase.from(table).delete().eq('user_id',user.id).eq(column,id)
        : await supabase.from(table).insert({ user_id: user.id, [column]: id })
      if (result.error && result.error.code !== '23505') throw result.error
      destination = value(form,'returnTo') === 'shop' ? '/shop' : table === 'follows' ? '/shops/'+id : '/products/'+id
    } else if (action === 'cart') {
      if (!id) throw new Error('Missing product.')
      const qty = number(form,'quantity')
      if (qty > 999) throw new Error('Quantity must be at most 999.')
      const { data: existing, error: readError } = await supabase.from('cart_items').select('id,qty').eq('user_id',user.id).eq('product_id',id).is('variant_id',null).maybeSingle()
      if (readError) throw readError
      const result = existing
        ? await supabase.from('cart_items').update({qty: Math.min(999,existing.qty+qty)}).eq('id',existing.id)
        : await supabase.from('cart_items').insert({user_id:user.id,product_id:id,qty})
      if (result.error) throw result.error
      const returnTo = value(form,'returnTo')
      destination = /^\/products\/[0-9a-f-]{36}$/i.test(returnTo) ? returnTo : '/cart'
    } else if (action === 'removeCart') {
      const { error } = await supabase.from('cart_items').delete().eq('id',id).eq('user_id',user.id)
      if (error) throw error
      destination = '/cart'
    } else if (action === 'order') {
      const key = value(form,'key')
      if (!uuid(key)) throw new Error('Invalid checkout key.')
      const { error } = await supabase.rpc('place_order',{p_shop:id,p_address:{address:value(form,'address')},p_method:'pay_on_delivery',p_key:key})
      if (error) throw error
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
      const { error } = await supabase.rpc('advance_order',{p_order:id,p_stage:stage})
      if (error) throw error
      destination = '/orders/'+id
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
        const { data: owned, error } = await supabase.from('shops').select('id').eq('id',id).eq('owner_id',user.id).maybeSingle()
        if (error || !owned) throw new Error('You cannot edit this shop.')
      }
      const slugName = name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
      const slug = (slugName || 'shop')+'-'+crypto.randomUUID().slice(0,8)
      const logo = await uploadPhoto(supabase,form,user.id,'shop-media')
      const cover = await uploadPhoto(supabase,form,user.id,'shop-media','cover')
      const shopType = value(form,'shop_type') || 'retail'
      if (!['retail','wholesale'].includes(shopType)) throw new Error('Choose retail or wholesale.')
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
        ? await supabase.from('shops').update({ ...details, ...(logo ? {logo_url:logo} : {}), ...(cover ? {cover_url:cover} : {}) }).eq('id',id).eq('owner_id',user.id).select('id').single()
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
    } else if (action === 'product') {
      const shop = value(form,'shop')
      if (!uuid(shop)) throw new Error('Select a shop.')
      const categoryName = value(form,'category')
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
      const photo = await uploadPhoto(supabase,form,user.id,'product-photos')
      const { data: product, error } = await supabase.from('products').insert({shop_id:shop,category_id:categoryId,title:value(form,'title'),description:value(form,'description'),price_mwk:number(form,'price'),stock:number(form,'stock'),status:'active'}).select('id').single()
      if (error || !product) throw error || new Error('Could not create product.')
      if (photo) {
        const result = await supabase.from('product_photos').insert({product_id:product.id,url:photo,sort_order:0})
        if (result.error) throw result.error
      }
    } else if (action === 'vehicle') {
      const type = value(form,'type')
      if (!['kabaza','car','minibus','truck_1t','truck_2t','truck_3t'].includes(type)) throw new Error('Invalid vehicle type.')
      const photo = await uploadPhoto(supabase,form,user.id,'vehicle-photos')
      const { data: vehicle, error } = await supabase.from('vehicles').insert({owner_id:user.id,vehicle_type:type,plate:value(form,'plate'),capacity:number(form,'capacity'),photo_url:photo}).select('id').single()
      if (error || !vehicle) throw error || new Error('Could not create vehicle.')
      const result = await supabase.from('listings').insert({vehicle_id:vehicle.id,vehicle_type:type,listing_mode:'standing_rank',origin_rank:value(form,'origin'),destination:value(form,'destination'),price_mwk:number(form,'price'),status:'active'})
      if (result.error) throw result.error
      destination = '/travel'
    } else if (action === 'request') {
      const type = value(form,'type')
      if (!['kabaza_ride','intercity_lift','parcel','cargo_1t','cargo_2t','cargo_3t'].includes(type)) throw new Error('Invalid request type.')
      const { error } = await supabase.from('requests').insert({user_id:user.id,request_type:type,origin:value(form,'origin'),destination:value(form,'destination'),needed_at:value(form,'needed'),details:value(form,'description'),offer_price_mwk:number(form,'price')})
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
  }
  if (failure) {
    const back = value(form,'returnTo')
    const allowed = /^\/(create|cart|me|travel|move|products\/[0-9a-f-]+|shops\/[0-9a-f-]+|vehicles\/[0-9a-f-]+|orders\/[0-9a-f-]+|jobs\/[0-9a-f-]+)(\?[^#]*)?$/i
    redirect((allowed.test(back) ? back : '/me')+(back.includes('?') && allowed.test(back) ? '&' : '?')+'error='+encodeURIComponent(failure))
  }
  revalidatePath('/', 'layout')
  redirect(destination)
}

export async function mergeGuestBag(entries: Array<{ productId: string, quantity: number }>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !Array.isArray(entries)) return false
  const valid = entries.slice(0,50).filter(entry => entry && uuid(entry.productId) && Number.isSafeInteger(entry.quantity) && entry.quantity > 0)
  if (!valid.length) return false
  const ids = valid.map(entry => entry.productId)
  const { data: products, error: productsError } = await supabase.from('products').select('id').in('id',ids).eq('status','active')
  if (productsError || !products) return false
  const available = new Set(products.map(product => product.id))
  for (const entry of valid) {
    if (!available.has(entry.productId)) continue
    const { data: existing, error: readError } = await supabase.from('cart_items').select('id,qty').eq('user_id',user.id).eq('product_id',entry.productId).is('variant_id',null).maybeSingle()
    if (readError) return false
    const qty = Math.min(999,entry.quantity)
    const result = existing
      ? await supabase.from('cart_items').update({qty:Math.min(999,existing.qty+qty)}).eq('id',existing.id)
      : await supabase.from('cart_items').insert({user_id:user.id,product_id:entry.productId,qty})
    if (result.error) return false
  }
  revalidatePath('/', 'layout')
  return true
}

export async function setBagQuantity(productId: string, quantity: number) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !uuid(productId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999) return
  const { error } = await supabase.from('cart_items').update({qty:quantity}).eq('user_id',user.id).eq('product_id',productId).is('variant_id',null)
  if (!error) revalidatePath('/', 'layout')
}

export async function removeBagItem(productId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !uuid(productId)) return
  const { error } = await supabase.from('cart_items').delete().eq('user_id',user.id).eq('product_id',productId).is('variant_id',null)
  if (!error) revalidatePath('/', 'layout')
}
