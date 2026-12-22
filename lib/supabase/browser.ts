import { createBrowserClient } from '@supabase/ssr'
import { supabaseConfig } from './config'
import { supabaseCookieOptions } from './cookie-options'

export function createClient() {
  const { url, key } = supabaseConfig()
  return createBrowserClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
}
