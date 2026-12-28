'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'

function safeDestination(value: string) {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/'
}

export function AuthForm({
  initialError = '',
  returnTo = '/',
}: {
  initialError?: string
  returnTo?: string
}) {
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
        options: {
          redirectTo: callback.toString(),
          queryParams: { access_type: 'offline', prompt: 'select_account' },
        },
      })
      if (error) throw error
    } catch (error) {
      const text = error instanceof Error ? error.message.toLowerCase() : ''
      setMessage(
        text.includes('cancel')
          ? 'Sign-in was cancelled. You can try again whenever you are ready.'
          : text.includes('network')
            ? 'You appear to be offline. Check your connection and try again.'
            : 'Google sign-in could not be started. Check that pop-ups are allowed, then try again.'
      )
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div>
          <Link className="brand" href="/" style={{ display: 'inline-block', marginBottom: 14 }}>
            DoorStep<span>·</span>
          </Link>
          <h1>Welcome to DoorStep</h1>
          <p className="muted">
            Shop stores across Malawi with escrow protection. Pay only when your order arrives.
          </p>
        </div>

        <button
          type="button"
          className="secondary social-button"
          disabled={busy}
          onClick={googleSignIn}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 48 48">
            <path
              fill="#4285F4"
              d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.6c3.9-3.6 6.1-8.8 6.1-15z"
            />
            <path
              fill="#34A853"
              d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.2c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20.4 20.4 0 0 0 24 44z"
            />
            <path
              fill="#FBBC05"
              d="M12.6 27.4a12 12 0 0 1 0-7.8v-5.3H5.8a20.1 20.1 0 0 0 0 18.4z"
            />
            <path
              fill="#EA4335"
              d="M24 11.2c3 0 5.6 1 7.7 3l5.8-5.8A19.4 19.4 0 0 0 24 3 20.4 20.4 0 0 0 5.8 14.3l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"
            />
          </svg>
          {busy ? 'Connecting…' : 'Continue with Google'}
        </button>

        {message && (
          <p role="status" className="notice error">
            {message}
          </p>
        )}

        <Link className="auth-guest-link" href="/">
          Browse shops as a guest <span aria-hidden="true">→</span>
        </Link>
      </div>

      <p className="muted" style={{ marginTop: 18, fontSize: '0.88rem' }}>
        By continuing, you agree to our{' '}
        <Link href="/privacy" style={{ color: 'var(--ds-primary-dark)', fontWeight: 700 }}>
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  )
}
