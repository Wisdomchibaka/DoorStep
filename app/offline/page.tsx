export default function OfflinePage() {
  return (
    <main className="public-page">
      <header className="public-header">
        <a className="brand" href="/" aria-label="Doorstep home">Doorstep<span>.</span></a>
        <span className="muted">Offline</span>
      </header>
      <section className="public-hero" aria-labelledby="offline-title">
        <p className="public-kicker">You’re offline</p>
        <h1 id="offline-title">Doorstep needs a connection for this page.</h1>
        <p>Reconnect to browse shops, check rides and send parcels. Your account and order information stay private on this device.</p>
        <a className="primary" href="/">Try again</a>
      </section>
      <footer className="public-footer"><span>Doorstep Technologies</span><a href="/privacy">Privacy</a></footer>
    </main>
  )
}
