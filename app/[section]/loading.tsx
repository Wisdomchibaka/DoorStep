import Link from 'next/link'
import { Navigation } from '@/components/Navigation'

export default function SectionLoading() {
  return <div className="shell">
    <header className="top">
      <Link className="brand" href="/shop">DoorStep<span>·</span></Link>
      <span className="route-loading-spinner" role="status">Loading page…</span>
    </header>
    <main className="content" aria-busy="true">
      <div className="route-loading-skeleton" aria-hidden="true">
        <span/><span/><span/>
      </div>
    </main>
    <footer className="company-footer">DoorStep Technologies</footer>
    <Navigation/>
  </div>
}
