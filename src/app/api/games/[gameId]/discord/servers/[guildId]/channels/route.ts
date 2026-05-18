import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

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

    const res = await fetch(
      `${process.env.DISCORD_API_URL}/servers/${guildId}/channels`,
      { headers: { 'X-API-Key': process.env.API_SECRET! } }
    )
    const channels = await res.json() // array plano
    return Response.json({ channels })
  } catch {
    return Response.json({ channels: [] })
  }
}
