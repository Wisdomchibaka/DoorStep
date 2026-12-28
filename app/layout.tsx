import type { Metadata, Viewport } from 'next'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import './globals.css'

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL('https://doorsteptech.vercel.app'),
  title: 'DoorStep · Marketplace for Malawi',
  applicationName: 'DoorStep',
  appleWebApp: { capable: true, title: 'DoorStep', statusBarStyle: 'default' },
  icons: { apple: '/icons/icon-180.png' },
  description:
    'Discover local shops across Malawi, pay safely with mobile money in escrow, and receive delivery at your doorstep or pickup point.',
  openGraph: {
    title: 'DoorStep · Marketplace for Malawi',
    description: 'Shop stores across Malawi with escrow-protected mobile money payments.',
    siteName: 'DoorStep',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
