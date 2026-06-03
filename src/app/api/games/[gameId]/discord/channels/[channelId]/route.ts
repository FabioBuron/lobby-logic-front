import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

export const dynamic = 'force-dynamic'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string; channelId: string }> }
) {
  const [{ userId, getToken }, { gameId, channelId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const convexId = gameId as Id<'games'>

  try {
    const { use_name_as_context } = await req.json()
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    console.log(`[Discord API] PATCH channel ${channelId} for game ${game.numeric_id}`)

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${channelId}?game_id=${game.numeric_id}&user_id=${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
      },
      body: JSON.stringify({ use_name_as_context }),
    })
    
    console.log(`[Discord API] PATCH result: ${res.status}`)
    return new Response(null, { status: res.status })
  } catch (err) {
    console.error(`[Discord API] PATCH handler crashed:`, err)
    return Response.json({ error: 'Error interno' }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string; channelId: string }> }
) {
  const [{ userId, getToken }, { gameId, channelId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const convexId = gameId as Id<'games'>

  try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    console.log(`[Discord API] Removing channel ${channelId} from game ${game.numeric_id}`)

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${channelId}?game_id=${game.numeric_id}&user_id=${userId}`, {
      method: 'DELETE',
      headers: {
        'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
      },
    })
    
    console.log(`[Discord API] DELETE result: ${res.status}`)
    // 204 = desactivado OK, 404 = ya no existía en el monitor (mismo resultado)
    const status = res.status === 404 ? 204 : res.status
    return new Response(null, { status })
  } catch (err) {
    console.error(`[Discord API] DELETE handler crashed:`, err)
    return Response.json({ error: 'Error interno' }, { status: 500 })
  }
}
