import Link from 'next/link'

export default function Home() {
  return <main className="public-page">
    <header className="public-header">
      <Link className="brand" href="/">DoorStep<span>·</span></Link>
      <Link className="secondary" href="/auth">Sign in</Link>
    </header>
    <section className="public-hero">
      <p className="public-kicker">DoorStep Technologies</p>
      <h1>Shop and connect on DoorStep</h1>
      <p>DoorStep is a marketplace connecting buyers with local shops, sellers, drivers and delivery providers. Discover goods and transport services, or sign in to open your own shop.</p>
      <div className="row wrap"><Link className="primary" href="/shop">Explore shops</Link><Link className="secondary" href="/warehouse">DoorStep Warehouse</Link><Link className="secondary" href="/travel">Explore Travel</Link></div>
    </section>
    <footer className="public-footer"><span>DoorStep Technologies</span><Link href="/privacy">Privacy policy</Link></footer>
  </main>
}
