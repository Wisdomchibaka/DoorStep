'use client'

import { useEffect, useRef, useState } from 'react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function InstallAppBanner() {
  const prompt = useRef<InstallPromptEvent | null>(null)
  const [visible, setVisible] = useState(false)
  const [ios, setIos] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const isInstalled = window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    if (isInstalled) return

    const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    setIos(isAppleMobile)
    setVisible(isAppleMobile || isMobile)

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault()
      prompt.current = event as InstallPromptEvent
      setVisible(true)
    }
    function onInstalled() {
      setVisible(false)
      setMessage('DoorStep is installed.')
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install() {
    const event = prompt.current
    if (event) {
      prompt.current = null
      await event.prompt()
      const choice = await event.userChoice
      setMessage(choice.outcome === 'accepted' ? 'DoorStep is being installed.' : 'You can install DoorStep later from your browser menu.')
      if (choice.outcome === 'accepted') setVisible(false)
      return
    }

    setMessage(ios
      ? 'In Safari, tap Share, then Add to Home Screen.'
      : 'Open your browser menu and choose Install app or Add to Home Screen.')
  }

  if (!visible) return null

  return <aside className="install-banner" aria-label="Install DoorStep">
    <span className="install-banner-icon" aria-hidden="true">↓</span>
    <span className="install-banner-copy"><strong>Install DoorStep</strong><small>Add it to your home screen for quick access.</small>
      {message && <small role="status">{message}</small>}</span>
    <button type="button" className="primary install-banner-button" onClick={() => void install()}>Install</button>
  </aside>
}
