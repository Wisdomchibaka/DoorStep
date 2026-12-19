import { AuthForm } from '@/components/AuthForm'
import { supabaseConfig } from '@/lib/supabase/config'
export default async function AuthPage({ searchParams }: { searchParams: Promise<{ error?: string, next?: string }> }) {
  const params = await searchParams
  const { url, key } = supabaseConfig()
  let googleEnabled = false
  try {
    const response = await fetch(url+'/auth/v1/settings', { headers: { apikey: key }, cache: 'no-store' })
    if (response.ok) {
      const settings = (await response.json()).external
      googleEnabled = settings?.google === true
    }
  } catch {
    // Keep Google sign-in unavailable if provider settings cannot be loaded.
  }
  const errors: Record<string, string> = {
    cancelled: 'Sign-in was cancelled. You can try again whenever you’re ready.',
    expired: 'Your sign-in link expired. Please try again.',
    failed: 'We couldn’t complete sign-in. Check your connection and try again.',
  }
  return <main className="auth-page"><AuthForm googleEnabled={googleEnabled} initialError={errors[params.error || ''] || ''} returnTo={params.next || '/me'}/></main>
}
