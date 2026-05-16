import { currentUser } from '@clerk/nextjs/server'
import DashboardPageClient from '@/components/layout/DashboardPageClient'

export default async function DashboardPage() {
  const user = await currentUser()
  
  return (
    <DashboardPageClient 
      userName={user?.firstName} 
    />
  )
}
