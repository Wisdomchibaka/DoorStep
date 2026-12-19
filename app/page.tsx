import Link from 'next/link'

export default function Home() {
  return <main className="public-page">
    <header className="public-header">
      <Link className="brand" href="/">Doorstep<span>·</span></Link>
      <Link className="secondary" href="/auth">Sign in</Link>
    </header>
    <section className="public-hero">
      <p className="public-kicker">Doorstep Technologies</p>
      <h1>Shop and connect on Doorstep</h1>
      <p>Doorstep is a marketplace connecting buyers with local shops, sellers, drivers and delivery providers. Discover goods and transport services, or sign in to open your own shop.</p>
      <div className="row wrap"><Link className="primary" href="/shop">Explore shops</Link><Link className="secondary" href="/warehouse">Doorstep Warehouse</Link><Link className="secondary" href="/travel">Explore Travel</Link></div>
    </section>
    <footer className="public-footer"><span>Doorstep Technologies</span><Link href="/privacy">Privacy policy</Link></footer>
  </main>
}
