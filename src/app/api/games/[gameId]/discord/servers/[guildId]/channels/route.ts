import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string; guildId: string }> }
) {
  const [{ userId, getToken }, { gameId, guildId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const convexId = gameId as Id<'games'>

  try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    console.log(`[Discord API] Fetching guild channels for guild ${guildId}, game ${game.numeric_id}`)
    const res = await fetch(
      `${process.env.DISCORD_API_URL}/servers/${guildId}/channels?game_id=${game.numeric_id}&user_id=${userId}&t=${Date.now()}`,
      {
        headers: { 'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)! },
        cache: 'no-store'
      }
    )

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      console.error(`[Discord API] Bot Discord error (Guild Channels):`, res.status, err)
      return Response.json({ channels: [] }, { status: 502 })
    }

    const channels = await res.json()
    console.log(`[Discord API] Found ${channels?.length ?? 0} guild channels for guild ${guildId}`)
    if (!Array.isArray(channels)) return Response.json({ channels: [] }, { status: 502 })
    
    return Response.json(
      { channels },
      { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } }
    )
  } catch (err) {
    console.error('Error en API guild channels:', err)
    return Response.json({ channels: [] })
  }
}
