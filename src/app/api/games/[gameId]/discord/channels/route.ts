import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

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

    // list[ChannelResponse] (array plano)
    console.log(`[Discord API] Fetching channels for game numeric_id: ${game.numeric_id}`)
    const res = await fetch(`${process.env.DISCORD_API_URL}/channels?game_id=${game.numeric_id}&t=${Date.now()}`, {
      headers: { 'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)! },
      cache: 'no-store'
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      console.error(`[Discord API] Error fetching channels (Status: ${res.status}):`, err)
      return Response.json({ channels: [] }, { status: 502 })
    }

    const channels = await res.json()
    console.log(`[Discord API] Found ${channels?.length ?? 0} channels for game ${game.numeric_id}`)
    if (!Array.isArray(channels)) return Response.json({ channels: [] }, { status: 502 })

    return Response.json(
      { channels },
      { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } }
    )
    } catch (err) {
    console.error('Error en API list channels:', err)
    return Response.json({ channels: [] })
    }
    }

    export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ gameId: string }> }
    ) {
    console.log(`[Discord API] POST request started`)
    const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
    if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const token = await getToken({ template: 'convex' })
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const convexId = gameId as Id<'games'>

    try {
    const body = await req.json().catch(e => {
      console.error("[Discord API] Error parsing POST body:", e)
      return null
    })
    if (!body) return Response.json({ error: 'Invalid JSON' }, { status: 400 })
    const { channel_id, use_name_as_context } = body

    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    console.log(`[Discord API] Adding channel ${channel_id} to game ${game.numeric_id}`)

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
      },
      body: JSON.stringify({
        channel_id,
        game_id: game.numeric_id,
        use_name_as_context
      }),
    })
    console.log(`[Discord API] POST channel result status: ${res.status}`)
    return new Response(null, { status: res.status })
    } catch (err) {
    console.error(`[Discord API] POST handler crashed:`, err)
    return Response.json({ error: 'Error interno' }, { status: 500 })
    }
    }

    export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ gameId: string }> }
    ) {
    const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
    if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const token = await getToken({ template: 'convex' })
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const convexId = gameId as Id<'games'>
    const { channel_id, use_name_as_context } = await req.json()

    try {
    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${channel_id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
      },
      body: JSON.stringify({ use_name_as_context }),
    })
    return new Response(null, { status: res.status })
    } catch {
    return Response.json({ error: 'Error de red' }, { status: 502 })
    }
    }

    export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ gameId: string }> }
    ) {
    console.log(`[Discord API] DELETE request started`)
    const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
    if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const token = await getToken({ template: 'convex' })
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const convexId = gameId as Id<'games'>

    try {
    const body = await req.json().catch(e => {
      console.error("[Discord API] Error parsing DELETE body:", e)
      return null
    })
    if (!body) return Response.json({ error: 'Invalid JSON' }, { status: 400 })
    const { channel_id } = body

    const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
    if (!game) return Response.json({ error: 'Not found' }, { status: 404 })

    console.log(`[Discord API] Removing channel ${channel_id} from game ${game.numeric_id}`)

    const res = await fetch(`${process.env.DISCORD_API_URL}/channels/${channel_id}`, {
      method: 'DELETE',
      headers: {
        'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
      },
    })
    console.log(`[Discord API] DELETE channel result status: ${res.status}`)
    return new Response(null, { status: res.status })
    } catch (err) {
    console.error(`[Discord API] DELETE handler crashed:`, err)
    return Response.json({ error: 'Error interno' }, { status: 500 })
    }
    }
