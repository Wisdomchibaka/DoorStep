'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import { EmptyState } from '@/components/UI'

type Notif = {
  id: string
  title: string
  body: string
  link: string | null
  read_at: string | null
  created_at: string
}

export function NotificationsFeed({
  userId,
  initial,
}: {
  userId: string
  initial: Notif[]
}) {
  const [items, setItems] = useState<Notif[]>(initial)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifs:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as Notif
          setItems((prev) => [row, ...prev])
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId])

  async function markAllRead() {
    const supabase = createClient()
    const now = new Date().toISOString()
    await supabase
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', userId)
      .is('read_at', null)
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || now })))
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        message="Order updates, delivery alerts, and payout confirmations will appear here."
      />
    )
  }

  return (
    <div className="form">
      <div className="row between">
        <span>{items.filter((i) => !i.read_at).length} unread</span>
        <button type="button" className="small-link" onClick={markAllRead}>
          Mark all read
        </button>
      </div>
      {items.map((n) => (
        <div
          key={n.id}
          className="card"
          style={{
            borderColor: n.read_at ? 'var(--ds-border)' : 'var(--ds-primary)',
            background: n.read_at ? 'var(--ds-surface)' : 'var(--ds-primary-tint)',
          }}
        >
          <div className="row between">
            <strong>{n.title}</strong>
            <small className="muted">{new Date(n.created_at).toLocaleDateString()}</small>
          </div>
          {n.body && <p style={{ margin: '4px 0 0', fontSize: '0.9rem' }}>{n.body}</p>}
          {n.link && (
            <Link className="small-link" href={n.link} style={{ marginTop: 8 }}>
              Open →
            </Link>
          )}
        </div>
      ))}
    </div>
  )
}
