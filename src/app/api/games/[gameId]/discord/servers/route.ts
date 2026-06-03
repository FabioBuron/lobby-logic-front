import { auth } from '@clerk/nextjs/server'
import { fetchQuery, fetchMutation } from 'convex/nextjs'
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

    // Obtener los servidores ya asignados en todo el sistema
    const assignedGuildIds = await fetchQuery(api.games.getAllAssignedGuildIds)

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

    const filteredServers: any[] = []

    for (const server of servers) {
      const guildId = server.guild_id

      // Si es el servidor asignado a este juego, lo incluimos
      if (game.discord_guild_id === guildId) {
        filteredServers.push(server)
        continue
      }

      // Si está asignado a otro juego/usuario, lo excluimos de raíz
      if (assignedGuildIds.includes(guildId)) {
        continue
      }

      // Si no está asignado a nadie en todo el sistema, lo auto-asociamos a este juego
      // de manera silenciosa
      try {
        await fetchMutation(api.games.updateGame, {
          gameId: convexId,
          discord_guild_id: guildId
        }, { token })
        console.log(`Auto-asociado servidor Discord ${guildId} ("${server.name}") al juego ${game.name} (${convexId})`)
        
        // Actualizamos la propiedad local para el resto del bucle
        game.discord_guild_id = guildId
        filteredServers.push(server)
      } catch (mutationErr) {
        console.error(`Error auto-asociando servidor Discord ${guildId}:`, mutationErr)
      }
    }

    return Response.json({ servers: filteredServers })
  } catch (err) {
    console.error('Error en API servers:', err)
    return Response.json({ servers: [] })
  }
}
