import Link from 'next/link'
import { Navigation } from './Navigation'
import { createClient } from '@/lib/supabase/server'

export async function Frame({ children, full = false }: { children: React.ReactNode, full?: boolean }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return <div className={'shell '+(full ? 'full' : '')}>
    <header className="top"><Link className="brand" href="/shop">Doorstep<span>·</span></Link>
      <div className="row"><Link className="round" href="/search" aria-label="Search">⌕</Link>
      {!user && <Link className="small-link" href="/auth">Sign in</Link>}</div>
    </header>
    <main className="content">{children}</main>
    <footer className="company-footer">Doorstep Technologies · <Link href="/privacy">Privacy policy</Link></footer>
    {!full && <Navigation/>}
  </div>
}
