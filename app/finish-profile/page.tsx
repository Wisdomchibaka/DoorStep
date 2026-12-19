import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

function safeDestination(value: string) {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/me'
}

async function saveProfile(form: FormData) {
  'use server'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth')
  const name = String(form.get('name') || '').trim()
  const area = String(form.get('area') || '').trim()
  const phone = String(form.get('phone') || '').replace(/[\s()-]/g, '')
  const next = safeDestination(String(form.get('next') || '/me'))
  if (!name || name.length > 120 || !area || area.length > 120 || !/^\+265[89]\d{8}$/.test(phone)) {
    redirect(`/finish-profile?next=${encodeURIComponent(next)}&error=invalid`)
  }
  const { error } = await supabase.from('profiles').update({ full_name: name, phone_whatsapp: phone, home_area: area }).eq('id', user.id)
  if (error) redirect(`/finish-profile?next=${encodeURIComponent(next)}&error=save`)
  redirect(next)
}

export default async function FinishProfile({ searchParams }: { searchParams: Promise<{ next?: string, error?: string }> }) {
  const { next: rawNext, error } = await searchParams
  const next = safeDestination(rawNext || '/me')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth')
  const { data: profile } = await supabase.from('profiles').select('full_name,avatar_url,phone_whatsapp,home_area').eq('id', user.id).maybeSingle()
  return <main className="auth-page"><section className="auth-wrap">
    <div className="auth-heading"><Link className="brand auth-brand" href="/shop"><span className="auth-mark" aria-hidden="true">D</span> DoorStep</Link><h1>Finish your profile</h1><p className="muted">Add a few details so people can reach you.</p></div>
    <form action={saveProfile} className="card form auth-card">
      {profile?.avatar_url && <img src={profile.avatar_url} alt="Your Google profile" width="64" height="64" style={{ borderRadius: '50%' }}/>}
      <input type="hidden" name="next" value={next}/>
      <label>Name<input name="name" defaultValue={profile?.full_name && profile.full_name !== 'Doorstep member' ? profile.full_name : user.user_metadata.full_name || user.user_metadata.name || ''} autoComplete="name" maxLength={120} required/></label>
      <label>WhatsApp number <small>(customers will use this to reach you)</small><input name="phone" type="tel" inputMode="tel" placeholder="+265 991 234 567" defaultValue={profile?.phone_whatsapp || ''} autoComplete="tel" required/></label>
      <label>Home area<input name="area" defaultValue={profile?.home_area || ''} autoComplete="address-level2" maxLength={120} required/></label>
      {error && <p role="alert" className="notice">{error === 'invalid' ? 'Enter your name, home area, and a valid Malawi number starting with +265.' : 'We couldn’t save your profile. Please try again.'}</p>}
      <button className="primary">Save and continue</button>
    </form>
  </section></main>
}
