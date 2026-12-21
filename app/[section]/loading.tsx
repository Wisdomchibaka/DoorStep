export default function SectionLoading() {
  return <main className="content route-loading" aria-busy="true" aria-label="Loading page">
    <div className="loading-heading" />
    <div className="loading-copy" />
    <section className="loading-section" aria-hidden="true">
      <div className="loading-heading small" />
      <div className="loading-grid">
        {[0, 1, 2, 3].map((item) => <div className="loading-card" key={item}>
          <div className="loading-image" />
          <div className="loading-line" />
          <div className="loading-line short" />
        </div>)}
      </div>
    </section>
    <span className="sr-only">Loading this page…</span>
  </main>
}

