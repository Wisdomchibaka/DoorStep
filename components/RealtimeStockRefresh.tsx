'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/browser'

export function RealtimeStockRefresh({ productIds }: { productIds: string[] }) {
  const router = useRouter()
  useEffect(() => {
    if (!productIds.length) return
    const supabase = createClient()
    const channel = supabase.channel('storefront-stock')
      .on('postgres_changes',{event:'*',schema:'public',table:'products',filter:`id=in.(${productIds.join(',')})`},()=>router.refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'product_variants',filter:`product_id=in.(${productIds.join(',')})`},()=>router.refresh())
      .subscribe()
    const interval = window.setInterval(() => router.refresh(),30_000)
    return () => { window.clearInterval(interval); void supabase.removeChannel(channel) }
  },[productIds,router])
  return null
}
