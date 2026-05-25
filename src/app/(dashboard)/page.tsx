import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import AuthenticatedDashboard from '@/components/layout/AuthenticatedDashboard'

export default async function DashboardPage() {
  try {
    const user = await currentUser()
    if (!user) {
      redirect('/login')
    }
    return <AuthenticatedDashboard userName={user?.firstName} />
  } catch (error) {
    console.error('Error al obtener el usuario actual (posible sesión eliminada):', error)
    redirect('/login')
  }
}
