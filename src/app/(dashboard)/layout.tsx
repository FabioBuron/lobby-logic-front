import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import DashboardClient from '@/components/layout/DashboardClient'

export default async function DashboardLayout({ 
  children,
  modal 
}: { 
  children: React.ReactNode
  modal: React.ReactNode
}) {
  const userId = 'user_2m1973Qo32P5W762S0x5L0H8T8u' // Mock Clerk user ID

  return (
    <DashboardClient>
      {children}
      {modal}
    </DashboardClient>
  )
}
