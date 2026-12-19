import { AuthForm } from '@/components/AuthForm'
import { supabaseConfig } from '@/lib/supabase/config'
export default async function AuthPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { url, key } = supabaseConfig()
  let googleEnabled = false
  try {
    const response = await fetch(url+'/auth/v1/settings', { headers: { apikey: key }, cache: 'no-store' })
    if (response.ok) googleEnabled = (await response.json()).external?.google === true
  } catch {
    // Keep Google sign-in unavailable if provider settings cannot be loaded.
  }
  return <main className="container"><AuthForm googleEnabled={googleEnabled} initialError={(await searchParams).error || ''}/></main>
}
