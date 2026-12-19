'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

export function AuthForm({ initialError = '', phoneEnabled = false }: { initialError?: string, phoneEnabled?: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<'login'|'signup'|'phone'|'code'>('login')
  const [phone, setPhone] = useState('')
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
      } else if (mode === 'phone') {
        const number = String(data.get('phone') || '').trim()
        const { error } = await client.auth.signInWithOtp({ phone: number })
        if (error) throw error
        setPhone(number); setMode('code'); setMessage('Enter the code sent to your phone.'); return
      } else {
        const { error } = await client.auth.verifyOtp({ phone, token: String(data.get('code') || '').trim(), type: 'sms' })
        if (error) throw error
      }
      router.replace('/me'); router.refresh()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Sign-in could not be completed.') }
    finally { setBusy(false) }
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
    <h1>{mode === 'signup' ? 'Create an account' : mode === 'code' ? 'Verify your code' : 'Sign in'}</h1>
    <p className="muted">Shop it. Send it. Ride it.</p>
    <form className="card form" onSubmit={submit}>
      {(mode === 'login' || mode === 'signup') && <>
        <label>Email<input type="email" name="email" autoComplete="email" required /></label>
        <label>Password<input type="password" name="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required /></label>
      </>}
      {mode === 'phone' && <label>Phone number<input name="phone" type="tel" placeholder="+265..." autoComplete="tel" required /></label>}
      {mode === 'code' && <label>SMS code<input name="code" inputMode="numeric" autoComplete="one-time-code" required /></label>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'phone' ? 'Send code' : mode === 'code' ? 'Verify and sign in' : 'Sign in'}</button>
      {message && <p role="status" className="notice">{message}</p>}
    </form>
    <div className="auth-links">
      {pendingEmail && <button disabled={busy} onClick={resend}>Resend confirmation</button>}
      <button onClick={() => change(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Create an account' : 'Back to email sign in'}</button>
      {phoneEnabled && mode !== 'phone' && mode !== 'code' && <button onClick={() => change('phone')}>Use phone number</button>}
      <Link href="/shop">Browse as a guest</Link>
    </div>
  </div>
}
