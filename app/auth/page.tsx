import { AuthForm } from '@/components/AuthForm'

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>
}) {
  const params = await searchParams
  const errors: Record<string, string> = {
    cancelled: 'Sign-in was cancelled. You can try again whenever you are ready.',
    expired: 'Your sign-in link expired. Please try again.',
    failed: 'We could not complete sign-in. Check your connection and try again.',
  }
  return (
    <main className="auth-page">
      <AuthForm
        initialError={errors[params.error || ''] || ''}
        returnTo={params.next || '/'}
      />
    </main>
  )
}
