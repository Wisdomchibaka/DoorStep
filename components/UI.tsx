import Link from 'next/link'

export function money(mwk: number | bigint | string | null | undefined): string {
  const n = Number(mwk ?? 0)
  return 'MK' + Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-US')
}

export function BasketIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 4h3l2.2 11.1a2 2 0 0 0 2 1.6h8.1a2 2 0 0 0 1.9-1.5L22 7H6" />
      <path d="m8 10 12.2-.4M8.8 13.1h10.5m-6-3.4.5 4.1m4.2-4.3-1.1 4.3" />
      <circle cx="10" cy="20" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="18" cy="20" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function Badge({
  tone = 'green',
  children,
}: {
  tone?: 'green' | 'teal' | 'blue' | 'amber' | 'orange' | 'red'
  children: React.ReactNode
}) {
  return <span className={`badge ${tone}`}>{children}</span>
}

export function EmptyState({
  title,
  message,
  actionHref,
  actionLabel,
}: {
  title: string
  message: string
  actionHref?: string
  actionLabel?: string
}) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      <p>{message}</p>
      {actionHref && actionLabel && (
        <Link className="primary" href={actionHref}>
          {actionLabel}
        </Link>
      )}
    </div>
  )
}

export function SkeletonCard() {
  return (
    <div className="card" aria-hidden="true">
      <div className="skeleton" style={{ height: 18, width: '48%', marginBottom: 10 }} />
      <div className="skeleton" style={{ height: 14, width: '80%', marginBottom: 8 }} />
      <div className="skeleton" style={{ height: 14, width: '60%' }} />
    </div>
  )
}
