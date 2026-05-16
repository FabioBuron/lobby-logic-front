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
  const apiSecret = process.env.API_SECRET!

  // 2. Actualizar estado en Convex
  await fetchMutation(api.games.updateGame, { gameId: convexId, active }, { token })

  // 3. Notificar a scrapers
  if (active) {
    // Reactivar Steam
    if (game.steam_enabled && game.steam_app_ids) {
      for (const app_id of game.steam_app_ids) {
        try {
          await fetch(`${process.env.STEAM_API_URL}/games`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
            body: JSON.stringify({ game_id: game.numeric_id, app_id, start_hour: game.scraper_start_hour }),
          })
        } catch {
          errors.push(`Steam app_id ${app_id}: error al reactivar`)
        }
      }
    }
    // Reactivar Reddit
    if (game.reddit_enabled && game.reddit_subreddits) {
      for (const subreddit of game.reddit_subreddits) {
        try {
          await fetch(`${process.env.REDDIT_API_URL}/games`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
            body: JSON.stringify({ game_id: game.numeric_id, subreddit, start_hour: game.scraper_start_hour }),
          })
        } catch {
          errors.push(`Reddit r/${subreddit}: error al reactivar`)
        }
      }
    }
  } else {
    // Pausar Steam
    if (game.steam_enabled && game.steam_app_ids) {
      for (const app_id of game.steam_app_ids) {
        try {
          await fetch(
            `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
        } catch {
          errors.push(`Steam app_id ${app_id}: error al pausar`)
        }
      }
    }
    // Pausar Reddit
    if (game.reddit_enabled && game.reddit_subreddits) {
      for (const subreddit of game.reddit_subreddits) {
        try {
          await fetch(
            `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
        } catch {
          errors.push(`Reddit r/${subreddit}: error al pausar`)
        }
      }
    }
  }

  return Response.json({
    status: errors.length === 0 ? 'ok' : 'ok_with_errors',
    errors,
  })
}
