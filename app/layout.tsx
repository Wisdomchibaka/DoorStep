import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Doorstep',
  applicationName: 'Doorstep',
  description: 'Doorstep connects buyers, shops, drivers and delivery providers. A Doorstep Technologies marketplace.',
  openGraph: {
    title: 'Doorstep',
    description: 'Shop, send and ride with Doorstep Technologies.',
    siteName: 'Doorstep',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>
}
