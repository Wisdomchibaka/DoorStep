'use client'

import { useEffect, useState } from 'react'

type OpeningHours = {
  timezone?: string
  days?: number[]
  open?: string
  close?: string
}

function calculateStatus(hours: OpeningHours, now = new Date()) {
  if (!hours.open || !hours.close) return null
  const toMinutes = (value: string) => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
    return match ? Number(match[1])*60+Number(match[2]) : null
  }
  const open = toMinutes(hours.open)
  const close = toMinutes(hours.close)
  if (open === null || close === null) return null
  let day = now.getDay()
  let minute = now.getHours()*60+now.getMinutes()
  if (hours.timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US',{
        timeZone:hours.timezone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
      }).formatToParts(now)
      const weekday = parts.find(part => part.type==='weekday')?.value
      const hour = Number(parts.find(part => part.type==='hour')?.value || '0')
      const minutePart = Number(parts.find(part => part.type==='minute')?.value || '0')
      const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
      day = weekdays.indexOf(weekday || '')
      minute = hour*60+minutePart
    } catch {}
  }
  if (hours.days?.length && !hours.days.includes(day)) return 'Closed'
  if (close > open) return minute >= open && minute < close ? 'Open now' : 'Closed'
  return minute >= open || minute < close ? 'Open now' : 'Closed'
}

export function LiveStoreStatus({ openingHours, label }: { openingHours: string; label: string }) {
  let parsed: OpeningHours = {}
  try { parsed = openingHours ? JSON.parse(openingHours) : {} } catch { parsed = {} }
  const [status,setStatus] = useState<string|null>(() => calculateStatus(parsed))
  useEffect(() => {
    const refresh = () => setStatus(calculateStatus(parsed))
    const timer = window.setInterval(refresh,60_000)
    return () => window.clearInterval(timer)
  },[openingHours])
  if (!status) return <span>{label}</span>
  return <span className={'store-live-status '+(status === 'Open now' ? 'open' : 'closed')}><span aria-hidden="true">●</span>{status}</span>
}
