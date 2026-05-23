import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchMutation, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  const convexId = gameId as Id<'games'>
  const body = await req.json()
  const { active } = body

  // 1. Obtener juego para validar dueño y tener numeric_id
  const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  const errors: string[] = []
  const apiSecret = (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!

  // 2. Actualizar estado en Convex
  await fetchMutation(api.games.updateGame, { gameId: convexId, active }, { token })

  // 3. Notificar a scrapers
  const sources = [
    { key: 'steam', enabled: game.steam_enabled },
    { key: 'reddit', enabled: game.reddit_enabled },
    { key: 'discord', enabled: game.discord_enabled }
  ]

  for (const src of sources) {
    if (!src.enabled) continue

    const baseUrl = process.env[`${src.key.toUpperCase()}_API_URL`]
    if (!baseUrl) continue

    try {
      const res = await fetch(`${baseUrl}/games/${game.numeric_id}/active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiSecret
        },
        body: JSON.stringify({ active }),
      })
      if (!res.ok && res.status !== 404) {
        errors.push(`${src.key}: error ${res.status} al ${active ? 'reactivar' : 'pausar'}`)
      }
    } catch {
      errors.push(`${src.key}: fallo de conexión al ${active ? 'reactivar' : 'pausar'}`)
    }
  }

  if (errors.length > 0) {
    return Response.json({ status: 'ok_with_errors', errors }, { status: 207 })
  }
  return Response.json({ status: 'ok', errors: [] })
  }
