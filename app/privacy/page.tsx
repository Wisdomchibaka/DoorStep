import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy policy | DoorStep', description: 'How DoorStep Technologies handles information in DoorStep.' }

export default function Privacy() {
  return <main className="public-page privacy-page">
    <header className="public-header"><Link className="brand" href="/">DoorStep<span>·</span></Link><Link className="secondary" href="/shop">Shop</Link></header>
    <h1>Privacy policy</h1>
    <p>DoorStep is operated by DoorStep Technologies. This policy explains how information is used when you use the marketplace.</p>
    <section><h2>Information we use</h2>
      <p>When you create an account, DoorStep uses your email address and account identifier to authenticate you. If you sign in with Google, Supabase Auth receives basic identity information such as your email and name from Google. Your name may be used in your DoorStep profile.</p>
      <p>You can also provide a home area, contact details, shop information, product listings, photos, delivery addresses and booking details. The information needed depends on the features you use.</p>
    </section>
    <section><h2>How information is used and shared</h2>
      <p>We use this information to maintain your session, display your profile and listings, and process orders and transport requests. Published shop and product details are visible to marketplace visitors. Order and delivery information is used by the participants who need it to fulfill the transaction.</p>
      <p>DoorStep uses Supabase for authentication, database and file storage services, and Vercel to host the application. Google handles the Google sign-in process when you choose that option.</p>
    </section>
    <section><h2>Your account</h2>
      <p>You can review and update your profile in Me and sign out there. Your browser stores session information to keep you signed in between visits.</p>
    </section>
    <footer className="public-footer"><span>DoorStep Technologies</span><Link href="/">Home</Link></footer>
  </main>
}
