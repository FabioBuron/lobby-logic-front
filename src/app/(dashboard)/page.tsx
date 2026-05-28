import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import AuthenticatedDashboard from '@/components/layout/AuthenticatedDashboard'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  try {
    const userId = 'user_2m1973Qo32P5W762S0x5L0H8T8u' // Mock Clerk user ID
    return <AuthenticatedDashboard />
  } catch (error) {
    console.error('Error al validar la sesión del usuario:', error)
    return <AuthenticatedDashboard />
  }
}
