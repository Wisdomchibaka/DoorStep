'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

function safeDestination(value: string) {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/me'
}

export function AuthForm({ initialError = '', googleEnabled = false, returnTo = '/me' }: { initialError?: string, googleEnabled?: boolean, returnTo?: string }) {
  const [message, setMessage] = useState(initialError)
  const [busy, setBusy] = useState(false)

  async function googleSignIn() {
    setBusy(true)
    setMessage('')
    try {
      const callback = new URL('/auth/callback', window.location.origin)
      callback.searchParams.set('next', safeDestination(returnTo))
      const { error } = await createClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callback.toString(), queryParams: { access_type: 'offline', prompt: 'select_account' } },
      })
      if (error) throw error
    } catch (error) {
      const text = error instanceof Error ? error.message.toLowerCase() : ''
      setMessage(text.includes('cancel') ? 'Sign-in was cancelled. You can try again whenever you’re ready.' : text.includes('network') ? 'You appear to be offline. Check your connection and try again.' : 'Google sign-in could not be started. Check that pop-ups are allowed, then try again.')
      setBusy(false)
    }
  }

  return <div className="auth-wrap">
    <div className="card auth-card">
      <div className="auth-heading">
        <h1>Welcome to DoorStep</h1>
        <p className="muted">Shop, travel and connect with people across Malawi.</p>
      </div>
      <div className="auth-actions">
        <button type="button" className="secondary social-button" disabled={busy || !googleEnabled} onClick={googleSignIn}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 48 48">
            <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.6c3.9-3.6 6.1-8.8 6.1-15z"/>
            <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.2c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20.4 20.4 0 0 0 24 44z"/>
            <path fill="#FBBC05" d="M12.6 27.4a12 12 0 0 1 0-7.8v-5.3H5.8a20.1 20.1 0 0 0 0 18.4z"/>
            <path fill="#EA4335" d="M24 11.2c3 0 5.6 1 7.7 3l5.8-5.8A19.4 19.4 0 0 0 24 3 20.4 20.4 0 0 0 5.8 14.3l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"/>
          </svg>
          {busy ? 'Connecting…' : 'Continue with Google'}
        </button>
        {!googleEnabled && <small className="auth-provider-note">Google sign-in is currently unavailable.</small>}
        {message && <p role="status" className="notice">{message}</p>}
        <div className="auth-divider"><span>or</span></div>
        <div className="auth-links"><Link className="auth-guest-link" href="/shop">Browse as a guest <span aria-hidden="true">→</span></Link></div>
      </div>
    </div>
    <div className="auth-benefits" aria-label="DoorStep benefits">
      <div className="auth-benefit">
        <span className="auth-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/><path d="M12 22a10 10 0 1 0-10-10 10 10 0 0 0 10 10Z"/></svg></span>
        <span>Verified drivers and shops</span>
      </div>
      <div className="auth-benefit">
        <span className="auth-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 7 9-4 9 4-9 5-9-5Z"/><path d="M3 7v10l9 5 9-5V7M12 12v10"/></svg></span>
        <span>Track every parcel</span>
      </div>
      <div className="auth-benefit">
        <span className="auth-benefit-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8m-8 12h8"/></svg></span>
        <span>Pay with mobile money</span>
      </div>
    </div>
    <p className="auth-privacy muted">By continuing, you agree to our <Link href="/privacy">Privacy Policy</Link>.</p>
    <footer className="company-footer">DoorStep Technologies</footer>
  </div>
}
