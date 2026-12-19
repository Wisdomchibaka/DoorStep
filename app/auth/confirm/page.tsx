import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Confirm your email | Doorstep',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

async function confirmEmail(form: FormData) {
  'use server'
  const token = String(form.get('token_hash') || '')
  if (!token || token.length > 512) redirect('/auth?error=Invalid+confirmation+link')
  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: 'email' })
  if (error) redirect('/auth?error=Confirmation+link+expired+or+invalid.+Sign+in+to+request+another.')
  redirect('/me')
}

export default async function ConfirmEmail({ searchParams }: { searchParams: Promise<{ token_hash?: string }> }) {
  const { token_hash } = await searchParams
  return <main className="auth-wrap">
    <div className="card auth-card">
      <h1>Confirm your email</h1>
      {token_hash && token_hash.length <= 512 ? <>
        <p>Confirm your email address to finish setting up Doorstep.</p>
        <form action={confirmEmail} className="form">
          <input type="hidden" name="token_hash" value={token_hash}/>
          <button className="primary">Confirm email</button>
        </form>
      </> : <p>This confirmation link is incomplete. Please sign in to request another.</p>}
      <Link href="/auth">Back to sign in</Link>
    </div>
  </main>
}
