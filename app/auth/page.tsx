import { AuthForm } from '@/components/AuthForm'
export default async function AuthPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <main className="container"><AuthForm initialError={(await searchParams).error || ''}/></main>
}
