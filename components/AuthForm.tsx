'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

export function AuthForm({ initialError = '', googleEnabled = false, facebookEnabled = false }: { initialError?: string, googleEnabled?: boolean, facebookEnabled?: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<'login'|'signup'>('login')
  const [message, setMessage] = useState(initialError)
  const [pendingEmail, setPendingEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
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
  async function socialSignIn(provider: 'google'|'facebook') {
    setBusy(true); setMessage('')
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin+'/auth/callback' }
      })
      if (error) throw error
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Social sign-in could not be started.')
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
  function change(next: typeof mode) { setMode(next); setMessage(''); setPendingEmail(''); setShowPassword(false) }
  return <div className="auth-wrap">
    <div className="auth-heading">
      <Link className="brand auth-brand" href="/shop"><span className="auth-mark" aria-hidden="true">D</span> Doorstep</Link>
      <h1>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
      <p className="muted">{mode === 'signup' ? 'Join the Doorstep marketplace.' : 'Sign in to your Doorstep account.'}</p>
    </div>
    <div className="card auth-card">
      <div className="social-buttons">
        <button type="button" className="secondary social-button" disabled={busy || !googleEnabled} onClick={() => socialSignIn('google')}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
          <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.6c3.9-3.6 6.1-8.8 6.1-15z"/>
          <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.2c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20.4 20.4 0 0 0 24 44z"/>
          <path fill="#FBBC05" d="M12.6 27.4a12 12 0 0 1 0-7.8v-5.3H5.8a20.1 20.1 0 0 0 0 18.4z"/>
          <path fill="#EA4335" d="M24 11.2c3 0 5.6 1 7.7 3l5.8-5.8A19.4 19.4 0 0 0 24 3 20.4 20.4 0 0 0 5.8 14.3l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"/>
        </svg>
        Continue with Google
        </button>
        <button type="button" className="secondary social-button" disabled={busy || !facebookEnabled} onClick={() => socialSignIn('facebook')}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="white" d="M13.6 20v-7h2.3l.4-2.8h-2.7V8.4c0-.8.3-1.4 1.5-1.4h1.4V4.5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.2V13h2.4v7z"/></svg>
          Continue with Facebook
        </button>
      </div>
      {(!googleEnabled || !facebookEnabled) && <small className="auth-provider-note">Unavailable sign-in options are currently disabled.</small>}
      <div className="auth-divider"><span>or continue with email</span></div>
      <form className="form" onSubmit={submit}>
        <label>Email address<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label>
        <div className="password-field">
          <label>Password<input type={showPassword ? 'text' : 'password'} name="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required /></label>
          <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)} aria-pressed={showPassword}>{showPassword ? 'Hide' : 'Show'}</button>
        </div>
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
        {message && <p role="status" className="notice">{message}</p>}
      </form>
    </div>
    <div className="auth-links">
      {pendingEmail && <button disabled={busy} onClick={resend}>Resend confirmation</button>}
      <span>{mode === 'login' ? 'New to Doorstep?' : 'Already have an account?'}</span>
      <button onClick={() => change(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Create an account' : 'Back to email sign in'}</button>
      <Link href="/shop">Browse as a guest</Link>
    </div>
    <footer className="company-footer">Doorstep Technologies</footer>
  </div>
}
