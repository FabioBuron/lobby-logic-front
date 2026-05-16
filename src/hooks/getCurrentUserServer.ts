import { currentUser } from '@clerk/nextjs/server'
import type { CurrentUser } from './useCurrentUser'

export async function getCurrentUserServer(): Promise<CurrentUser | null> {
  const user = await currentUser()
  if (!user) return null
  return {
    id: user.id,
    email: user.emailAddresses[0]?.emailAddress ?? null,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: user.fullName,
    imageUrl: user.imageUrl,
  }
}
