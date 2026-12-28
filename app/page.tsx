import Link from 'next/link'

export default function Home() {
  return <main className="public-page">
    <header className="public-header">
      <Link className="brand" href="/">DoorStep<span>·</span></Link>
      <form className="top-search" action="/search" role="search">
        <label className="sr-only" htmlFor="home-search">Search products and shops</label>
        <input id="home-search" type="search" name="q" placeholder="Search products and shops"/>
        <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button>
      </form>
      <Link className="secondary" href="/auth">Sign in</Link>
    </header>
    <section className="public-hero">
      <p className="public-kicker">DoorStep Technologies</p>
      <h1>Discover shops. Shop locally.</h1>
      <p>Find products from local shops, compare prices and connect directly with sellers. Open your own shop and reach more customers on DoorStep.</p>
      <div className="row wrap"><Link className="primary" href="/shop">Explore shops</Link><Link className="secondary" href="/auth">Open your shop</Link></div>
    </section>
    <footer className="public-footer"><span>DoorStep Technologies</span><Link href="/privacy">Privacy policy</Link></footer>
  </main>
}
