'use client'

import { useEffect, useState } from 'react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function ServiceWorkerRegistration() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showIosTip, setShowIosTip] = useState(false)
  const [dismissedInstall, setDismissedInstall] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // Track browsing before offering install
    const visits = Number(sessionStorage.getItem('ds-page-views') || 0) + 1
    sessionStorage.setItem('ds-page-views', String(visits))

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
    if (isIos && !isStandalone && visits >= 2 && !localStorage.getItem('ds-ios-install-dismissed')) {
      setShowIosTip(true)
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      if (visits >= 2 && !localStorage.getItem('ds-android-install-dismissed')) {
        setInstallPrompt(e as BeforeInstallPromptEvent)
      }
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.waiting) setWaitingWorker(reg.waiting)
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing
            if (!installing) return
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setWaitingWorker(installing)
              }
            })
          })
        })
        .catch(() => {})
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
    }
  }, [])

  function refreshApp() {
    if (!waitingWorker) return
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
    window.location.reload()
  }

  async function installAndroid() {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
    setDismissedInstall(true)
  }

  return (
    <>
      {waitingWorker && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 74,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            width: 'min(94%, 480px)',
            background: '#0F172A',
            color: '#FFFFFF',
            borderRadius: 14,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.25)',
          }}
        >
          <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
            New version of DoorStep is ready
          </span>
          <button
            type="button"
            onClick={refreshApp}
            style={{
              background: '#059669',
              color: '#fff',
              padding: '7px 12px',
              borderRadius: 9,
              fontWeight: 700,
              fontSize: '0.82rem',
            }}
          >
            Update
          </button>
        </div>
      )}

      {!dismissedInstall && (installPrompt || showIosTip) && (
        <div
          style={{
            position: 'fixed',
            bottom: 76,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            width: 'min(94%, 480px)',
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            borderRadius: 14,
            padding: '12px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ fontSize: '0.84rem', color: '#065F46' }}>
            <strong>Install DoorStep</strong>
            <div>
              {installPrompt
                ? 'Add DoorStep to your home screen for faster shopping.'
                : 'Tap Share (□↑) then "Add to Home Screen" to install DoorStep.'}
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            {installPrompt && (
              <button
                type="button"
                onClick={installAndroid}
                className="primary"
                style={{ minHeight: 36, padding: '6px 12px', fontSize: '0.8rem' }}
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDismissedInstall(true)
                localStorage.setItem(
                  installPrompt ? 'ds-android-install-dismissed' : 'ds-ios-install-dismissed',
                  '1'
                )
              }}
              aria-label="Dismiss install prompt"
              style={{ fontSize: '1.1rem', padding: '4px 8px', color: '#065F46' }}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  )
}
