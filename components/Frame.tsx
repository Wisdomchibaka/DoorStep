import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { CartBadgeLink } from '@/components/CartBadgeLink'
import { Navigation } from '@/components/Navigation'

export async function Frame({
  children,
  title,
  backHref,
  full = false,
}: {
  children: React.ReactNode
  title?: string
  backHref?: string
  full?: boolean
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [profileRes, cartRes] = user
    ? await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, avatar_url')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.from('cart_items').select('qty').eq('user_id', user.id),
      ])
    : [{ data: null }, { data: [] }]

  const profile = profileRes.data
  const cartCount = (cartRes.data || []).reduce((sum, r) => sum + (r.qty || 0), 0)

  const accountName = user
    ? profile?.full_name || user.email?.split('@')[0] || 'Account'
    : 'Sign in'

  const initials =
    accountName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p: string) => p[0]?.toUpperCase() || '')
      .join('') || 'DS'

  return (
    <div className={`shell ${full ? 'full' : ''}`.trim()}>
      <header className="top">
        <div className="row" style={{ minWidth: 0, gap: 10 }}>
          {backHref ? (
            <Link className="top-back" href={backHref} aria-label="Go back">
              ←
            </Link>
          ) : (
            <Link className="brand" href="/">
              DoorStep<span>·</span>
            </Link>
          )}
          {title && <span className="top-title">{title}</span>}
        </div>

        <div className="top-actions">
          <CartBadgeLink authenticated={Boolean(user)} serverCount={cartCount} />
          <Link className="account-link" href={user ? '/me' : '/auth'}>
            {user &&
              (profile?.avatar_url ? (
                <img className="account-avatar" src={profile.avatar_url} alt="" />
              ) : (
                <span className="account-avatar" aria-hidden="true">
                  {initials}
                </span>
              ))}
            <span className="account-name">{accountName}</span>
          </Link>
        </div>
      </header>

      <main className="content">{children}</main>

      <footer className="company-footer">
        DoorStep Technologies · <Link href="/privacy">Privacy policy</Link>
      </footer>
      {!full && <Navigation />}
    </div>
  )
}
