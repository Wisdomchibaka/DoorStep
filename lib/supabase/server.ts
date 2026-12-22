import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { supabaseConfig } from './config'
import { supabaseCookieOptions } from './cookie-options'

export async function createClient() {
  const store = await cookies()
  const { url, key } = supabaseConfig()
  return createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          items.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // Server components cannot write cookies. The proxy refreshes them.
        }
      },
    },
  })
}
