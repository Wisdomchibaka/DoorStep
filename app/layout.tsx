import type { Metadata } from 'next'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://doorsteptech.vercel.app'),
  title: 'Doorstep',
  applicationName: 'Doorstep',
  appleWebApp: { capable: true, title: 'Doorstep', statusBarStyle: 'default' },
  icons: { apple: '/icons/icon-180.png' },
  description: 'Doorstep connects buyers, shops, drivers and delivery providers. A Doorstep Technologies marketplace.',
  openGraph: {
    title: 'Doorstep',
    description: 'Shop, send and ride with Doorstep Technologies.',
    siteName: 'Doorstep',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<ServiceWorkerRegistration /></body></html>
}
