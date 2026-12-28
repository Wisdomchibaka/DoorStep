import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Badge } from '@/components/UI'
import { SubmitButton } from '@/components/SubmitButton'
import { createClient } from '@/lib/supabase/server'
import { signOutAction, updateProfileAction } from '@/app/me/actions'

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <Frame title="Account" backHref="/">
        <div className="card">
          <h1>Sign in to DoorStep</h1>
          <p className="muted">
            Sign in with Google to open a shop, manage orders, or check out.
          </p>
          <Link className="primary" href="/auth?next=/me">
            Continue with Google
          </Link>
        </div>
      </Frame>
    )
  }

  const [{ data: profile }, { data: campuses }, { data: shop }] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, phone, default_campus_id, is_admin, courier_status')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('campuses')
      .select('id, name, short_name')
      .eq('is_active', true)
      .order('sort_order'),
    supabase.from('shops').select('id, name, approval_status').eq('owner_id', user.id).maybeSingle(),
  ])

  return (
    <Frame title="Account" backHref="/">
      <div className="card">
        <div className="row between wrap">
          <div>
            <h1>{profile?.full_name || 'Doorstep Member'}</h1>
            <p className="muted">{user.email}</p>
          </div>
          <div className="row wrap">
            {profile?.is_admin && <Badge tone="blue">Admin</Badge>}
            {profile?.courier_status === 'approved' && <Badge tone="teal">Courier</Badge>}
            <Badge tone="green">Buyer & Seller</Badge>
          </div>
        </div>

        <div className="row wrap" style={{ marginTop: 14 }}>
          {shop ? (
            <Link className="primary" href="/sell">
              My shop ({shop.name})
            </Link>
          ) : (
            <Link className="primary" href="/sell/open">
              Open a shop
            </Link>
          )}
          <Link className="secondary" href="/notifications">
            Notifications
          </Link>
          <Link className="secondary" href="/courier">
            Courier
          </Link>
          {profile?.is_admin && (
            <Link className="secondary" href="/admin">
              Admin Console
            </Link>
          )}
          <form action={signOutAction}>
            <SubmitButton className="secondary" pendingLabel="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </div>

      <section>
        <h2>Your Details</h2>
        {params.saved && <p className="notice success">Profile saved.</p>}
        {params.error && <p className="notice error">{params.error}</p>}
        <form action={updateProfileAction} className="card form">
          <label>
            Full name
            <input
              name="full_name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={profile?.full_name || ''}
              placeholder="Your full name"
            />
          </label>
          <label>
            Phone number (used for delivery updates, never shared publicly)
            <input
              name="phone"
              type="tel"
              maxLength={30}
              defaultValue={profile?.phone || ''}
              placeholder="e.g. 0999 123 456"
            />
          </label>
          <label>
            Default location
            <select name="default_campus_id" defaultValue={profile?.default_campus_id || ''}>
              <option value="">Select your location</option>
              {(campuses || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.short_name} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <SubmitButton>Save profile</SubmitButton>
        </form>
      </section>
    </Frame>
  )
}
