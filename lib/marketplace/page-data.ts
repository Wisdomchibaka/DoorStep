import { redirect, notFound } from 'next/navigation'
import { currentUser } from '@/lib/data'
import { marketplaceEnabled } from './config'

export async function marketContext() {
  if (!marketplaceEnabled()) notFound()
  const context = await currentUser()
  if (!context.user) redirect('/auth')
  const { data: shops, error } = await context.db.from('shops').select('id,name,shop_type').eq('owner_id',context.user.id)
  if (error) throw new Error('Could not load your shops.')
  return { db:context.db, user:context.user, shops:shops || [] }
}
export function checked<T>(result: { data: T | null; error: { message: string } | null }, message: string): T {
  if (result.error || result.data === null) throw new Error(message)
  return result.data
}
