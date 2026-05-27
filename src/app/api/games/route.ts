import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchMutation } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { gameSchema } from '@/lib/schemas'

export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth()
  if (!userId) {
    return Response.json({ error: 'No autenticado' }, { status: 401 })
  }

  const body = await req.json()
  
  // Validar con Zod
  const validation = gameSchema.safeParse(body)
  if (!validation.success) {
    return Response.json(
      { error: validation.error.issues[0].message },
      { status: 422 }
    )
  }

  const {
    name,
    slug,
    steam_enabled,
    steam_app_ids,
    reddit_enabled,
    reddit_subreddits: rawRedditSubreddits,
    discord_enabled,
    scraper_start_hour,
  } = validation.data

  const reddit_subreddits = rawRedditSubreddits?.map(s => s.replace(/^r\//, '').trim())

  // Token de Clerk para que fetchMutation pueda llamar a Convex autenticado
  const token = await getToken({ template: 'convex' })
  if (!token) {
    return Response.json({ error: 'Token de Convex no disponible' }, { status: 401 })
  }

  let gameId: string
  let numeric_id: number

  try {
    const result = await fetchMutation(
      api.games.createGame,
      {
        name,
        slug,
        steam_enabled: !!steam_enabled,
        steam_app_ids: steam_app_ids ?? [],
        reddit_enabled: !!reddit_enabled,
        reddit_subreddits: reddit_subreddits ?? [],
        discord_enabled: !!discord_enabled,
        scraper_start_hour: scraper_start_hour ?? 9,
      },
      { token }
    )
    gameId = result.gameId
    numeric_id = result.numeric_id
  } catch (err: any) {
    return Response.json(
      { error: err.message ?? 'Error al crear el juego en Convex' },
      { status: 400 }
    )
  }

  const errors: string[] = []
  const apiSecret = (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
  const startHour = scraper_start_hour ?? 9
  const syncTasks: Promise<void>[] = []

  // ── Activar Steam ─────────────────────────────────────────────────────────
  if (steam_enabled && steam_app_ids?.length) {
    steam_app_ids.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(`${process.env.STEAM_API_URL}/games`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-Key': apiSecret,
            },
            body: JSON.stringify({
              game_id: numeric_id,
              app_id,
              start_hour: startHour,
            }),
          })
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Steam app_id ${app_id}: ${err.detail ?? res.statusText}`)
          }
        } catch {
          errors.push(`Steam app_id ${app_id}: error de red`)
        }
      })())
    })
  }

  // ── Activar Reddit ────────────────────────────────────────────────────────
  if (reddit_enabled && reddit_subreddits?.length) {
    reddit_subreddits.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(`${process.env.REDDIT_API_URL}/games`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-Key': apiSecret,
            },
            body: JSON.stringify({
              game_id: numeric_id,
              subreddit,
              start_hour: startHour,
            }),
          })
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Reddit r/${subreddit}: ${err.detail ?? res.statusText}`)
          }
        } catch {
          errors.push(`Reddit r/${subreddit}: error de red`)
        }
      })())
    })
  }

  // Esperar sincronización externa
  await Promise.all(syncTasks)

  // ── Discord se activa por separado desde el dashboard (ver §5 referencia) ─

  return Response.json({
    gameId,
    numeric_id,
    status: errors.length === 0 ? 'created' : 'created_with_errors',
    errors,
  })
}
