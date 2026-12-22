import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { supabaseConfig } from './config'

export function createServiceClient() {
  const { url } = supabaseConfig()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim()
  if (!serviceKey) return null
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
