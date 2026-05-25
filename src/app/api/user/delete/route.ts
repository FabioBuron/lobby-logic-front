import { NextRequest } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return Response.json({ error: 'No autenticado' }, { status: 401 })
    }

    // Eliminar el usuario en Clerk de forma segura en el servidor
    const client = await clerkClient()
    await client.users.deleteUser(userId)

    return Response.json({ success: true })
  } catch (error: any) {
    console.error('Error al eliminar usuario en Clerk:', error)
    return Response.json({ error: error.message ?? 'Error al eliminar la cuenta' }, { status: 500 })
  }
}
