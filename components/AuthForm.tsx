'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

export function AuthForm({ initialError = '', googleEnabled = false }: { initialError?: string, googleEnabled?: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<'login'|'signup'>('login')
  const [message, setMessage] = useState(initialError)
  const [pendingEmail, setPendingEmail] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true); setMessage('')
    try {
      const client = createClient()
      const email = String(data.get('email') || '').trim()
      const password = String(data.get('password') || '')
      if (mode === 'login') {
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data: result, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin+'/auth/callback' } })
        if (error) throw error
        if (!result.session) { setPendingEmail(email); setMessage('Check your email to confirm your account.'); return }
      }
      router.replace('/me'); router.refresh()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Sign-in could not be completed.') }
    finally { setBusy(false) }
  }
  async function googleSignIn() {
    setBusy(true); setMessage('')
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin+'/auth/callback' }
      })
      if (error) throw error
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google sign-in could not be started.')
      setBusy(false)
    }
  }
  async function resend() {
    setBusy(true)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup', email: pendingEmail,
        options: { emailRedirectTo: window.location.origin+'/auth/callback' }
      })
      if (error) throw error
      setMessage('If confirmation is still required, a new email has been requested.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not resend confirmation.') }
    finally { setBusy(false) }
  }
  function change(next: typeof mode) { setMode(next); setMessage(''); setPendingEmail('') }
  return <div className="auth-wrap">
    <Link className="brand" href="/shop">doorstep<span>·</span></Link>
    <h1>{mode === 'signup' ? 'Create an account' : 'Sign in'}</h1>
    <p className="muted">Shop it. Send it. Ride it.</p>
    <form className="card form" onSubmit={submit}>
      <>
        <label>Email<input type="email" name="email" autoComplete="email" required /></label>
        <label>Password<input type="password" name="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required /></label>
      </>
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      <button type="button" className="secondary" disabled={busy || !googleEnabled} onClick={googleSignIn}>Continue with Google</button>
      {!googleEnabled && <small>Google sign-in is awaiting provider configuration.</small>}
      {message && <p role="status" className="notice">{message}</p>}
    </form>
    <div className="auth-links">
      {pendingEmail && <button disabled={busy} onClick={resend}>Resend confirmation</button>}
      <button onClick={() => change(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Create an account' : 'Back to email sign in'}</button>
      <Link href="/shop">Browse as a guest</Link>
    </div>
  </div>
}
