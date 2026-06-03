import { mutation, query, internalMutation, internalQuery } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'
import { aggMsgsTotal, aggMsgsLowConf } from './aggregates'
// ─── Helpers de autenticación ─────────────────────────────────────────────────

type AuthUserIds = {
  primary: string
  all: string[]
}

async function requireAuth(ctx: any): Promise<AuthUserIds> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error('No autenticado')
  }
  return {
    primary: identity.tokenIdentifier,
    all: Array.from(new Set([identity.tokenIdentifier, identity.subject])),
  }
}

function ownsGame(game: { owner_id: string } | null, userIds: AuthUserIds) {
  return !!game && userIds.all.includes(game.owner_id)
}

async function listOwnedGames(ctx: any, userIds: AuthUserIds) {
  const byPrimary = await ctx.db
    .query('games')
    .withIndex('by_owner', (q: any) => q.eq('owner_id', userIds.primary))
    .take(100)

  if (byPrimary.length > 0 || userIds.all.length === 1) {
    return byPrimary
  }

  return await ctx.db
    .query('games')
    .withIndex('by_owner', (q: any) => q.eq('owner_id', userIds.all[1]))
    .take(100)
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export const listGames = query({
  args: {},
  handler: async (ctx) => {
    const userIds = await requireAuth(ctx)
    return await listOwnedGames(ctx, userIds)
  },
})

export const getGame = query({
  args: { gameId: v.id('games') },
  handler: async (ctx, { gameId }) => {
    const userIds = await requireAuth(ctx)
    const game = await ctx.db.get(gameId)
    if (!ownsGame(game, userIds)) {
      return null
    }
    return game
  },
})

export const markGameAsViewed = mutation({
  args: { gameId: v.id('games') },
  handler: async (ctx, { gameId }) => {
    const userIds = await requireAuth(ctx)
    const game = await ctx.db.get(gameId)
    if (!ownsGame(game, userIds)) {
      throw new Error('Sin permisos o juego no encontrado')
    }
    await ctx.db.patch(gameId, { last_viewed_at: Date.now() })
  },
})

export const getGameBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const userIds = await requireAuth(ctx)
    const game = await ctx.db
      .query('games')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .first()
    
    if (!ownsGame(game, userIds)) {
      return null
    }
    return game
  },
})

/**
 * Consulta de estadísticas globales para el dashboard.
 */
export const dashboardStats = query({
  args: { now_ms: v.optional(v.number()) },
  returns: v.record(v.string(), v.object({
    low_confidence_count: v.number(),
    messages_7d_count: v.number(),
  })),
  handler: async (ctx, { now_ms }) => {
    const userIds = await requireAuth(ctx)
    const games = await listOwnedGames(ctx, userIds)

    // El cliente pasa now_ms redondeado a la hora para maximizar cache hits
    const sevenDaysAgoSeconds = now_ms !== undefined
      ? (now_ms - 7 * 24 * 60 * 60 * 1000) / 1000
      : undefined

    const bounds7d = sevenDaysAgoSeconds !== undefined
      ? { lower: { key: sevenDaysAgoSeconds, inclusive: true } as const }
      : undefined

    const result: Record<string, { low_confidence_count: number; messages_7d_count: number }> = {}

    await Promise.all(games.map(async (game: any) => {
      const [lowConf, msgs7d] = await Promise.all([
        aggMsgsLowConf.count(ctx, { namespace: game.numeric_id }),
        aggMsgsTotal.count(ctx, { namespace: game.numeric_id, bounds: bounds7d }),
      ])
      result[game.numeric_id.toString()] = {
        low_confidence_count: lowConf,
        messages_7d_count: msgs7d,
      }
    }))

    return result
  },
})

/**
 * Query interna para que los scrapers identifiquen un juego por su numeric_id.
 */
export const getByNumericIdInternal = internalQuery({
  args: { numeric_id: v.number() },
  handler: async (ctx, { numeric_id }) => {
    return await ctx.db
      .query('games')
      .withIndex('by_numeric_id', (q) => q.eq('numeric_id', numeric_id))
      .first()
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const createGame = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    steam_enabled: v.boolean(),
    steam_app_ids: v.optional(v.array(v.number())),
    reddit_enabled: v.boolean(),
    reddit_subreddits: v.optional(v.array(v.string())),
    discord_enabled: v.boolean(),
    discord_guild_id: v.optional(v.string()),
    scraper_start_hour: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { primary: owner_id } = await requireAuth(ctx)

    // A5: Comprobar unicidad de slug
    const existing = await ctx.db.query('games')
      .withIndex('by_slug', q => q.eq('slug', args.slug))
      .first()
    if (existing) throw new Error('Ya existe un juego con ese slug')

    // Generar ID numérico incremental (A6: usando índice por nombre)
    const counter = await ctx.db.query('counters')
      .withIndex('by_name', q => q.eq('name', 'game_counter'))
      .first()
    const numeric_id = (counter?.value || 0) + 1
    if (counter) {
      await ctx.db.patch(counter._id, { value: numeric_id })
    } else {
      await ctx.db.insert('counters', { name: 'game_counter', value: numeric_id })
    }

    const now = Date.now()
    const gameId = await ctx.db.insert('games', {
      ...args,
      owner_id,
      numeric_id,
      active: true,
      created_at: now,
      updated_at: now,
    })

    return { gameId, numeric_id }
  },
})

export const updateGame = mutation({
  args: {
    gameId: v.id('games'),
    name: v.optional(v.string()),
    active: v.optional(v.boolean()),
    steam_enabled: v.optional(v.boolean()),
    steam_app_ids: v.optional(v.array(v.number())),
    reddit_enabled: v.optional(v.boolean()),
    reddit_subreddits: v.optional(v.array(v.string())),
    discord_enabled: v.optional(v.boolean()),
    discord_guild_id: v.optional(v.string()),
    scraper_start_hour: v.optional(v.number()),
    scraper_running: v.optional(v.boolean()),
  },
  handler: async (ctx, { gameId, ...args }) => {
    const userIds = await requireAuth(ctx)
    const existing = await ctx.db.get(gameId)
    if (!ownsGame(existing, userIds)) {
      throw new Error('Permiso denegado')
    }

    await ctx.db.patch(gameId, {
      ...args,
      updated_at: Date.now(),
    })
  },
})

export const setScraperRunningInternal = internalMutation({
  args: {
    numeric_id: v.number(),
    running: v.boolean(),
  },
  handler: async (ctx, { numeric_id, running }) => {
    const game = await ctx.db
      .query('games')
      .withIndex('by_numeric_id', (q) => q.eq('numeric_id', numeric_id))
      .first()
    if (!game) throw new Error('Juego no encontrado')
    await ctx.db.patch(game._id, { scraper_running: running })
  },
})

/**
 * Borrado físico de un juego y disparo de limpieza asíncrona de datos.
 */
export const deleteGame = mutation({
  args: { gameId: v.id('games') },
  handler: async (ctx, { gameId }) => {
    const userIds = await requireAuth(ctx)
    const game = await ctx.db.get(gameId)
    if (!game || !ownsGame(game, userIds)) {
      throw new Error('Permiso denegado')
    }

    // Disparar limpieza recursiva asíncrona de mensajes y chunks
    await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { 
      game_numeric_id: game.numeric_id 
    })

    await ctx.db.delete(gameId)
  },
})

// ─── Lógica de Mantenimiento Asíncrono ───────────────────────────────────────

/**
 * Limpieza recursiva de datos de un juego.
 * Convex limita las operaciones por transacción, por lo que el borrado
 * de miles de mensajes debe ser fragmentado y asíncrono.
 */
export const cleanupGameData = internalMutation({
  args: { game_numeric_id: v.number(), cursor: v.optional(v.string()) },
  handler: async (ctx, { game_numeric_id, cursor }) => {
    // 1. Notifications (lote 100)
    const notifs = await ctx.db
      .query('notifications')
      .withIndex('by_game', (q) => q.eq('game_id', game_numeric_id))
      .take(100)
    for (const n of notifs) await ctx.db.delete(n._id)
    if (notifs.length > 0) {
      await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { game_numeric_id })
      return
    }

    // 2. Alerts (lote 100)
    const alerts = await ctx.db
      .query('alerts')
      .withIndex('by_game', (q) => q.eq('game_id', game_numeric_id))
      .take(100)
    for (const a of alerts) await ctx.db.delete(a._id)
    if (alerts.length > 0) {
      await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { game_numeric_id })
      return
    }

    const oldStats = await ctx.db
    .query('game_stats' as any)
    .withIndex('by_game', (q: any) => q.eq('game_id', game_numeric_id))
    .first()
  if (oldStats) await ctx.db.delete(oldStats._id)

    // 3. Messages + chunks + chunk_vectors paginados
    const page = await ctx.db
      .query('messages')
      .withIndex('by_game', (q) => q.eq('game_id', game_numeric_id))
      .paginate({ cursor: cursor ?? null, numItems: 25 })

    for (const msg of page.page) {
      // chunk_vectors por mensaje
      const vectors = await ctx.db
        .query('chunk_vectors')
        .withIndex('by_message', (q) => q.eq('message_id', msg._id))
        .take(500)
      for (const v of vectors) await ctx.db.delete(v._id)

      // chunks por mensaje
      const chunks = await ctx.db
        .query('chunks')
        .withIndex('by_message', (q) => q.eq('message_id', msg._id))
        .take(500)
      for (const c of chunks) await ctx.db.delete(c._id)

      await ctx.db.delete(msg._id)
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, {
        game_numeric_id,
        cursor: page.continueCursor,
      })
    }
  },
})

/**
 * Elimina todos los juegos del usuario autenticado (borrado de cuenta).
 */
export const deleteAllUserGames = mutation({
  args: {},
  handler: async (ctx) => {
    const userIds = await requireAuth(ctx)
    const gamesToClean = []
    for (const id of userIds.all) {
      const games = await ctx.db
        .query('games')
        .withIndex('by_owner', (q) => q.eq('owner_id', id))
        .collect()
      gamesToClean.push(...games)
    }

    // Evitar duplicados por si tokenIdentifier y subject coinciden o se cruzan
    const uniqueGames = Array.from(new Map(gamesToClean.map(g => [g._id, g])).values())

    for (const game of uniqueGames) {
      // Disparar limpieza recursiva asíncrona de mensajes y chunks
      await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { 
        game_numeric_id: game.numeric_id 
      })
      await ctx.db.delete(game._id)
    }
    return { success: true, count: uniqueGames.length }
  },
})

/**
 * Retorna todos los discord_guild_id asignados a algún juego en el sistema.
 * Es una query pública para que la API de Next.js pueda obtenerlos y filtrar servidores de otros usuarios.
 */
export const getAllAssignedGuildIds = query({
  args: {},
  handler: async (ctx) => {
    const games = await ctx.db.query('games').collect()
    return games
      .map(g => g.discord_guild_id)
      .filter((id): id is string => !!id)
  }
})

