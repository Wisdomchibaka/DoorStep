import type { Metadata } from 'next'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://doorsteptech.vercel.app'),
  title: 'DoorStep',
  applicationName: 'DoorStep',
  appleWebApp: { capable: true, title: 'DoorStep', statusBarStyle: 'default' },
  icons: { apple: '/icons/icon-180.png' },
  description: 'DoorStep connects buyers, shops, drivers and delivery providers. A DoorStep Technologies marketplace.',
  openGraph: {
    title: 'DoorStep',
    description: 'Shop, send and ride with DoorStep Technologies.',
    siteName: 'DoorStep',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<ServiceWorkerRegistration /></body></html>
}
