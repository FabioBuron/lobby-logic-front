import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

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

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}`, {
      headers: { 'X-API-Key': process.env.API_SECRET! },
    })
    const data = await res.json()
    return Response.json(data)
  } catch {
    return Response.json({ channels: [] })
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  const convexId = gameId as Id<'games'>
  const { channel_id, use_name_as_context } = await req.json()

  try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}/${channel_id}`, {
      method: 'PATCH',
      headers: { 
        'Content-Type': 'application/json',
        'X-API-Key': process.env.API_SECRET! 
      },
      body: JSON.stringify({ use_name_as_context }),
    })
    return new Response(null, { status: res.status })
  } catch {
    return Response.json({ error: 'Error de red' }, { status: 502 })
  }
}
