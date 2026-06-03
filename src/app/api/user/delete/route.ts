import { NextRequest } from 'next/server'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { fetchMutation } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'

export async function POST(req: NextRequest) {
  try {
    const { userId, getToken } = await auth()
    if (!userId) {
      return Response.json({ error: 'No autenticado' }, { status: 401 })
    }

    // 1. Obtener token de Convex
    const token = await getToken({ template: 'convex' })
    if (!token) {
      return Response.json({ error: 'Token de Convex no disponible' }, { status: 401 })
    }

    // 2. Eliminar datos en la API de Discord externa (VPS)
    if (process.env.DISCORD_API_URL) {
      try {
        const apiSecret = (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
        const discordRes = await fetch(`${process.env.DISCORD_API_URL}/users/${userId}`, {
          method: 'DELETE',
          headers: {
            'X-API-Key': apiSecret
          }
        })
        if (!discordRes.ok) {
          console.error(`Error al eliminar datos de Discord en VPS: ${discordRes.status}`)
        }
      } catch (discordErr) {
        console.error('Error de red al eliminar datos de Discord en VPS:', discordErr)
      }
    }

    // 3. Eliminar todos los juegos y datos del usuario en Convex
    await fetchMutation(api.games.deleteAllUserGames, {}, { token })

    // 4. Eliminar el usuario en Clerk de forma segura en el servidor
    const client = await clerkClient()
    await client.users.deleteUser(userId)

    return Response.json({ success: true })
  } catch (error: any) {
    console.error('Error al eliminar usuario:', error)
    return Response.json({ error: error.message ?? 'Error al eliminar la cuenta' }, { status: 500 })
  }
}

