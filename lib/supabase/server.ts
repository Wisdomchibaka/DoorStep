import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { supabaseConfig } from './config'
import type { Database } from './database'

export async function createClient() {
  const store = await cookies()
  const { url, key } = supabaseConfig()
  return createServerClient<Database>(url, key, {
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
