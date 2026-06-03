import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const convexId = gameId as Id<'games'>

  try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    // Obtener servidores disponibles del bot filtrados por este juego
    const botRes = await fetch(`${process.env.DISCORD_API_URL}/servers?game_id=${game.numeric_id}&user_id=${userId}`, {
      headers: { 'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)! },
      cache: 'no-store'
    })

    if (!botRes.ok) {
      const err = await botRes.json().catch(() => ({}))
      console.error('Bot Discord error:', botRes.status, err)
      return Response.json({ servers: [] }, { status: 502 })
    }

    const servers = await botRes.json()
    if (!Array.isArray(servers)) return Response.json({ servers: [] }, { status: 502 })

    return Response.json({ servers })
  } catch (err) {
    console.error('Error en API servers:', err)
    return Response.json({ servers: [] })
  }
}
