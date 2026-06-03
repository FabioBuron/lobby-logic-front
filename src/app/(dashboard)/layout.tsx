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
  const { userId } = await auth()

  if (!userId) {
    redirect('/login')
  }

  return (
    <DashboardClient>
      {children}
      {modal}
    </DashboardClient>
  )
}
