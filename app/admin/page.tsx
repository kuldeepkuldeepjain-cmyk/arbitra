import { requireRole } from '@/lib/role-middleware'
import AdminClient from '@/components/admin-client'
import { getAllExchangeSignupLinks } from '@/app/actions/exchange-signup-links'

export const metadata = {
  title: 'Admin Panel - Arbitrage IQ',
  description: 'System administration and user management',
}

export default async function AdminPage() {
  await requireRole('admin')
  const initialExchangeSignupLinks = await getAllExchangeSignupLinks()

  return (
    <div className="min-h-screen bg-gradient-to-br from-card via-slate-800 to-card">
      <AdminClient initialExchangeSignupLinks={initialExchangeSignupLinks} />
    </div>
  )
}
