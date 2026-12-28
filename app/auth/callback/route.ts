import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next')
  const destination =
    next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(new URL(destination, request.url))
    }
  }

  const cancelled = request.nextUrl.searchParams.get('error') === 'access_denied'
  return NextResponse.redirect(
    new URL(
      cancelled
        ? `/auth?error=cancelled&next=${encodeURIComponent(destination)}`
        : `/auth?error=failed&next=${encodeURIComponent(destination)}`,
      request.url
    )
  )
}
