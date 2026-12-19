import { AuthForm } from '@/components/AuthForm'
import { supabaseConfig } from '@/lib/supabase/config'
export default async function AuthPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { url, key } = supabaseConfig()
  let googleEnabled = false
  let facebookEnabled = false
  try {
    const response = await fetch(url+'/auth/v1/settings', { headers: { apikey: key }, cache: 'no-store' })
    if (response.ok) {
      const settings = (await response.json()).external
      googleEnabled = settings?.google === true
      facebookEnabled = settings?.facebook === true
    }
  } catch {
    // Keep Google sign-in unavailable if provider settings cannot be loaded.
  }
  return <main className="auth-page"><AuthForm googleEnabled={googleEnabled} facebookEnabled={facebookEnabled} initialError={(await searchParams).error || ''}/></main>
}
