import { AuthForm } from '@/components/AuthForm'
import { supabaseConfig } from '@/lib/supabase/config'
export default async function AuthPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { url, key } = supabaseConfig()
  let phoneEnabled = false
  try {
    const response = await fetch(url+'/auth/v1/settings', { headers: { apikey: key }, cache: 'no-store' })
    if (response.ok) phoneEnabled = (await response.json()).external?.phone === true
  } catch {
    // Keep phone sign-in unavailable if settings cannot be loaded.
  }
  return <main className="container"><AuthForm phoneEnabled={phoneEnabled} initialError={(await searchParams).error || ''}/></main>
}
