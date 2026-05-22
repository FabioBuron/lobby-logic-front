import { currentUser } from '@clerk/nextjs/server'
import AuthenticatedDashboard from '@/components/layout/AuthenticatedDashboard'

export default async function DashboardPage() {
  const user = await currentUser()
  return <AuthenticatedDashboard userName={user?.firstName} />
}
