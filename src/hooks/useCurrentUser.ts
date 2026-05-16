/**
 * useCurrentUser — Capa de abstracción de autenticación
 *
 * AHORA: Clerk
 * MIGRAR A BETTERAUTH: Solo cambiar este archivo y AuthProvider.
 * Los componentes que usen este hook no necesitan tocarse.
 *
 * BetterAuth drop-in compatibility.
 */
import { useUser } from '@clerk/nextjs'

export interface CurrentUser {
  id: string
  email: string | null
  firstName?: string | null
  lastName?: string | null
  fullName?: string | null
  imageUrl?: string
}

export function useCurrentUser() {
  const { user, isLoaded, isSignedIn } = useUser()

  if (!isLoaded) {
    return { user: null, isLoaded: false, isSignedIn: false }
  }

  if (!isSignedIn || !user) {
    return { user: null, isLoaded: true, isSignedIn: false }
  }

  return {
    user: {
      id: user.id,
      email: user.primaryEmailAddress?.emailAddress ?? null,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: user.fullName,
      imageUrl: user.imageUrl,
    },
    isLoaded: true,
    isSignedIn: true,
  }
}
