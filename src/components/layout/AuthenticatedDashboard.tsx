'use client'

import { Authenticated } from 'convex/react'
import DashboardPageClient from './DashboardPageClient'

export default function AuthenticatedDashboard({ userName }: { userName?: string | null }) {
  return (
    <Authenticated>
      <DashboardPageClient userName={userName} />
    </Authenticated>
  )
}
