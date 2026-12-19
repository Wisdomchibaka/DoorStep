import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next')
  const destination = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/me'
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return NextResponse.redirect(new URL('/auth?error=failed', request.url))
      const { data: profile } = await supabase.from('profiles').select('full_name,phone_whatsapp,home_area').eq('id', user.id).maybeSingle()
      const incomplete = !profile?.full_name || profile.full_name === 'Doorstep member' || !profile.phone_whatsapp || !profile.home_area
      const target = incomplete ? `/finish-profile?next=${encodeURIComponent(destination)}` : destination
      return NextResponse.redirect(new URL(target, request.url))
    }
  }
  const cancelled = request.nextUrl.searchParams.get('error') === 'access_denied'
  return NextResponse.redirect(new URL(cancelled ? `/auth?error=cancelled&next=${encodeURIComponent(destination)}` : `/auth?error=failed&next=${encodeURIComponent(destination)}`, request.url))
}
