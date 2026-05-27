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
    reddit_subreddits: rawRedditSubreddits,
    discord_enabled,
    scraper_start_hour,
  } = validation.data

  const reddit_subreddits = rawRedditSubreddits?.map(s => s.replace(/^r\//, '').trim())

  // 1. Obtener estado actual
  const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  const errors: string[] = []
  const apiSecret = (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
  const startHour = scraper_start_hour ?? game.scraper_start_hour ?? 9

  const syncTasks: Promise<void>[] = []

  // ── Sincronizar Steam ─────────────────────────────────────────────────────
  if (steam_enabled !== undefined || steam_app_ids !== undefined) {
    const prevIds = new Set(game.steam_app_ids ?? [])
    const targetIds = steam_app_ids ?? game.steam_app_ids ?? []
    
    // Solo si Steam está activo o se está activando
    if (steam_enabled ?? game.steam_enabled) {
      const newIds  = targetIds.filter(id => !prevIds.has(id))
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

      const removedIds = [...prevIds].filter(id => !targetIds.includes(id))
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
    } else if (game.steam_enabled && steam_enabled === false) {
      // Se desactivó Steam por completo
      [...prevIds].forEach(app_id => {
        syncTasks.push((async () => {
          try {
            await fetch(`${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`, { method: 'DELETE', headers: { 'X-API-Key': apiSecret } })
          } catch {}
        })())
      })
    }
  }

  // ── Sincronizar Reddit ────────────────────────────────────────────────────
  if (reddit_enabled !== undefined || reddit_subreddits !== undefined) {
    const prevSubs = new Set(game.reddit_subreddits ?? [])
    const targetSubs = reddit_subreddits ?? game.reddit_subreddits ?? []

    // Si se activa Reddit globalmente, debemos mandar todos los subreddits, no solo los nuevos de la diferencia
    const isActivatingGlobal = !game.reddit_enabled && reddit_enabled === true

    if (reddit_enabled ?? game.reddit_enabled) {
      const newSubs = isActivatingGlobal
        ? targetSubs
        : targetSubs.filter(s => !prevSubs.has(s))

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
              const errMsg = err.detail ?? res.statusText
              // Si el error es simplemente que ya existe en el Kernel, lo toleramos e ignoramos
              if (errMsg && (errMsg.includes('ya existe') || errMsg.toLowerCase().includes('already exists'))) {
                console.log(`[Reddit Sync] Subreddit r/${subreddit} ya existe en el Kernel. Ignorando error de duplicado.`)
              } else {
                errors.push(`Reddit r/${subreddit}: ${errMsg}`)
              }
            }
          } catch {
            errors.push(`Reddit r/${subreddit}: error de red`)
          }
        })())
      })

      const removedSubs = [...prevSubs].filter(s => !targetSubs.includes(s))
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
    } else if (game.reddit_enabled && reddit_enabled === false) {
      [...prevSubs].forEach(subreddit => {
        syncTasks.push((async () => {
          try {
            await fetch(`${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`, { method: 'DELETE', headers: { 'X-API-Key': apiSecret } })
          } catch {}
        })())
      })
    }
  }

  // ── Actualizar start_hour en Reddit si cambió ────────────────────────────
  if (scraper_start_hour !== undefined && scraper_start_hour !== game.scraper_start_hour) {
    const activeSubs = game.reddit_subreddits ?? []
    if ((reddit_enabled ?? game.reddit_enabled) && activeSubs.length > 0) {
      activeSubs.forEach(subreddit => {
        syncTasks.push((async () => {
          try {
            await fetch(
              `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
              { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
            )
            const res = await fetch(`${process.env.REDDIT_API_URL}/games`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
              body: JSON.stringify({ game_id: game.numeric_id, subreddit, start_hour: scraper_start_hour }),
            })
            if (!res.ok) errors.push(`Reddit start_hour r/${subreddit}: ${res.statusText}`)
          } catch {
            errors.push(`Reddit start_hour r/${subreddit}: error de red`)
          }
        })())
      })
    }
  }
  // ── Actualizar start_hour en Steam si cambió ─────────────────────────────
  if (scraper_start_hour !== undefined && scraper_start_hour !== game.scraper_start_hour) {
    const activeIds = game.steam_app_ids ?? []
    if ((steam_enabled ?? game.steam_enabled) && activeIds.length > 0) {
      activeIds.forEach(app_id => {
        syncTasks.push((async () => {
          try {
            await fetch(
              `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
              { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
            )
            const res = await fetch(`${process.env.STEAM_API_URL}/games`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
              body: JSON.stringify({ game_id: game.numeric_id, app_id, start_hour: scraper_start_hour }),
            })
            if (!res.ok) errors.push(`Steam start_hour ${app_id}: ${res.statusText}`)
          } catch {
            errors.push(`Steam start_hour ${app_id}: error de red`)
          }
        })())
      })
    }
  }

  // 2. Sincronizar con Kernel
  await Promise.all(syncTasks)

  // 3. Actualizar Convex
  const { active } = validation.data
  await fetchMutation(
    api.games.updateGame,
    {
      gameId: convexId,
      name,
      active,
      steam_enabled,
      steam_app_ids,
      reddit_enabled,
      reddit_subreddits,
      discord_enabled,
      scraper_start_hour,
    },
    { token }
  )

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
  const apiSecret = (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)!
  const syncTasks: Promise<void>[] = []

  // 1. Desactivar Steam
  if (game.steam_enabled && game.steam_app_ids) {
    game.steam_app_ids.forEach(app_id => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.STEAM_API_URL}/games/${game.numeric_id}/${app_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) errors.push(`Steam app_id ${app_id}: HTTP ${res.status}`)
        } catch {
          errors.push(`Steam app_id ${app_id}: error de red`)
        }
      })())
    })
  }

  // 2. Desactivar Reddit
  if (game.reddit_enabled && game.reddit_subreddits) {
    game.reddit_subreddits.forEach(subreddit => {
      syncTasks.push((async () => {
        try {
          const res = await fetch(
            `${process.env.REDDIT_API_URL}/games/${game.numeric_id}/${subreddit}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } }
          )
          if (!res.ok) errors.push(`Reddit r/${subreddit}: HTTP ${res.status}`)
        } catch {
          errors.push(`Reddit r/${subreddit}: error de red`)
        }
      })())
    })
  }

  // Esperar sincronización de scrapers
  await Promise.all(syncTasks)

  // 3. Desactivar canales Discord
  if (game.discord_enabled) {
    const channelsRes = await fetch(
      `${process.env.DISCORD_API_URL}/channels?game_id=${game.numeric_id}`,
      { headers: { 'X-API-Key': apiSecret } }
    ).catch(() => null)
    
    if (channelsRes?.ok) {
      const channels = await channelsRes.json().catch(() => [])
      await Promise.allSettled(
        channels.map((ch: any) =>
          fetch(`${process.env.DISCORD_API_URL}/channels/${ch.channel_id}`,
            { method: 'DELETE', headers: { 'X-API-Key': apiSecret } })
        )
      )
    }
  }

  // 4. Sólo entonces borrar en Convex
  await fetchMutation(api.games.deleteGame, { gameId: convexId }, { token })

  return Response.json({ status: 'deleted', errors })
}
