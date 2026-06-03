import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import AuthenticatedDashboard from '@/components/layout/AuthenticatedDashboard'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  try {
    const { userId } = await auth()
    if (!userId) {
      redirect('/login')
    }
    return <AuthenticatedDashboard />
  } catch (error) {
    console.error('Error al validar la sesión del usuario:', error)
    redirect('/login')
  }
}
