import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchMutation, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { gameSchema } from '@/lib/schemas'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  const convexId = gameId as Id<'games'>
  const body = await req.json()

  // Validar con Zod (parcial)
  const validation = gameSchema.partial().safeParse(body)
  if (!validation.success) {
    return Response.json(
      { error: validation.error.issues[0].message },
      { status: 422 }
    )
  }

  const {
    name,
    steam_enabled,
    steam_app_ids,
    reddit_enabled,
    reddit_subreddits,
    discord_enabled,
    scraper_start_hour,
  } = validation.data

  // Obtener estado actual y actualizar Convex en paralelo
  const [game] = await Promise.all([
    fetchQuery(api.games.getGame, { gameId: convexId }, { token }),
    fetchMutation(
      api.games.updateGame,
      {
        gameId: convexId,
        name,
        steam_enabled,
        steam_app_ids,
        reddit_enabled,
        reddit_subreddits,
        discord_enabled,
        scraper_start_hour,
      },
      { token }
    )
  ])

  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  const errors: string[] = []
  const apiSecret = process.env.API_SECRET!
  const startHour = scraper_start_hour ?? game.scraper_start_hour ?? 9

  const syncTasks: Promise<void>[] = []

  // ── Sincronizar Steam ─────────────────────────────────────────────────────
  if (steam_enabled && steam_app_ids?.length) {
    const prevIds = new Set(game.steam_app_ids ?? [])
    const newIds  = steam_app_ids.filter(id => !prevIds.has(id))
    
    newIds.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(`${process.env.STEAM_API_URL}/games`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
            body: JSON.stringify({ game_id: game.numeric_id, app_id, start_hour: startHour }),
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

    const removedIds = [...prevIds].filter(id => !steam_app_ids.includes(id))
    removedIds.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Steam app_id ${app_id}: error al desactivar (${err.detail ?? res.statusText})`)
          }
        } catch {
          errors.push(`Steam app_id ${app_id}: error de red al desactivar`)
        }
      })())
    })
  }

  if (steam_enabled === false && game.steam_enabled && game.steam_app_ids) {
    game.steam_app_ids.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Steam app_id ${app_id}: error al desactivar (${err.detail ?? res.statusText})`)
          }
        } catch {
          errors.push(`Steam app_id ${app_id}: error de red al desactivar`)
        }
      })())
    })
  }

  // ── Sincronizar Reddit ────────────────────────────────────────────────────
  if (reddit_enabled && reddit_subreddits?.length) {
    const prevSubs = new Set(game.reddit_subreddits ?? [])
    const newSubs  = reddit_subreddits.filter(s => !prevSubs.has(s))
    
    newSubs.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(`${process.env.REDDIT_API_URL}/games`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
            body: JSON.stringify({ game_id: game.numeric_id, subreddit, start_hour: startHour }),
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

    const removedSubs = [...prevSubs].filter(s => !reddit_subreddits.includes(s))
    removedSubs.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Reddit r/${subreddit}: error al desactivar (${err.detail ?? res.statusText})`)
          }
        } catch {
          errors.push(`Reddit r/${subreddit}: error de red al desactivar`)
        }
      })())
    })
  }

  if (reddit_enabled === false && game.reddit_enabled && game.reddit_subreddits) {
    game.reddit_subreddits.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) {
            const err = await res.json().catch(() => ({}))
            errors.push(`Reddit r/${subreddit}: error al desactivar (${err.detail ?? res.statusText})`)
          }
        } catch {
          errors.push(`Reddit r/${subreddit}: error de red al desactivar`)
        }
      })())
    })
  }

  // Esperar a que todas las tareas de sincronización terminen
  await Promise.all(syncTasks)

  return Response.json({
    status: errors.length === 0 ? 'updated' : 'updated_with_errors',
    errors,
  })
}

// ─── DELETE /api/games/[gameId] ───────────────────────────────────────────────

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  const convexId = gameId as Id<'games'>

  const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  const errors: string[] = []
  const apiSecret = process.env.API_SECRET!
  const syncTasks: Promise<void>[] = []

  // Desactivar Steam
  if (game.steam_enabled && game.steam_app_ids) {
    game.steam_app_ids.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          await fetch(
            `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
        } catch {
          errors.push(`Steam app_id ${app_id}: error de red`)
        }
      })())
    })
  }

  // Desactivar Reddit
  if (game.reddit_enabled && game.reddit_subreddits) {
    game.reddit_subreddits.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          await fetch(
            `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
        } catch {
          errors.push(`Reddit r/${subreddit}: error de red`)
        }
      })())
    })
  }

  // Esperar sincronización y luego eliminar definitivamente en Convex
  await Promise.all([
    ...syncTasks,
    fetchMutation(api.games.deleteGame, { gameId: convexId }, { token })
  ])

  return Response.json({ status: 'deleted', errors })
}
