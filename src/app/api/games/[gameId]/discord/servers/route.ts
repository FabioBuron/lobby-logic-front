import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { NextRequest } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  const convexId = gameId as Id<'games'>

  try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    // Obtener servidores disponibles del bot
    const botRes = await fetch(`${process.env.DISCORD_API_URL}/servers`, {
      headers: { 'X-API-Key': process.env.API_SECRET! },
    })
    const { servers: allServers } = await botRes.json()

    // Filtrar los que ya están monitoreados por este juego
    const channelsRes = await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}`, {
      headers: { 'X-API-Key': process.env.API_SECRET! },
    })
    const { channels } = await channelsRes.json()
    const monitoredGuildIds = new Set(
      channels
        .filter((ch: any) => ch.game_id === game.numeric_id)
        .map((ch: any) => ch.guild_id)
    )

    const servers = allServers.filter((s: any) => monitoredGuildIds.has(s.id))
    return Response.json({ servers })
  } catch {
    return Response.json({ servers: [] })
  }
}
