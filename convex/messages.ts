import { mutation, query, internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'
import { paginationOptsValidator } from 'convex/server'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function requireAuth(ctx: any): Promise<string> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error('No autenticado')
  }
  return identity.subject
}

async function requireGameAccess(ctx: any, game_id: number) {
  const userId = await requireAuth(ctx)
  const game = await ctx.db.query('games')
    .withIndex('by_numeric_id', (q: any) => q.eq('numeric_id', game_id))
    .first()
  if (!game || game.owner_id !== userId) throw new Error('Sin permisos')
  return game
}

export const fetchById = internalQuery({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => {
    return await ctx.db.get("messages", id)
  },
})

// ─── Queries ──────────────────────────────────────────────────────────────────

export const listMessages = query({
  args: {
    game_id: v.number(),
    paginationOpts: paginationOptsValidator,
    source_types: v.optional(v.array(v.string())),
    since_ms: v.optional(v.number()),
    low_confidence: v.optional(v.boolean()),
    labels: v.optional(v.array(v.string())),
    include_discarded: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { game_id, paginationOpts, source_types, since_ms, low_confidence, labels, include_discarded } = args

    await requireGameAccess(ctx, game_id)

    // Si busca low_confidence, usamos el índice dedicado
    if (low_confidence === true) {
      const p = await ctx.db.query('messages')
        .withIndex('by_low_confidence', q => q.eq('low_confidence', true).eq('game_id', game_id))
        .order('desc')
        .paginate(paginationOpts)

      p.page = p.page.filter(msg => {
        if (!include_discarded && msg.discarded) return false
        if (since_ms && msg.timestamp * 1000 < since_ms) return false
        if (source_types && source_types.length > 0 && !source_types.includes(msg.source_type)) return false
        if (labels && labels.length > 0) {
          const hasMatch = (msg.human_labels ?? msg.labels ?? []).some((l: string) => labels.includes(l))
          if (!hasMatch) return false
        }
        return true
      })
      return p
    }

    // Si hay exactamente una fuente, usamos el índice por fuente
    if (source_types?.length === 1) {
      const p = await ctx.db.query('messages')
        .withIndex('by_game_source', q => q.eq('game_id', game_id).eq('source_type', source_types[0] as any))
        .order('desc')
        .paginate(paginationOpts)

      p.page = p.page.filter(msg => {
        if (!include_discarded && msg.discarded) return false
        if (since_ms && msg.timestamp * 1000 < since_ms) return false
        if (low_confidence !== undefined && msg.low_confidence !== low_confidence) return false
        if (labels && labels.length > 0) {
          const hasMatch = (msg.human_labels ?? msg.labels ?? []).some((l: string) => labels.includes(l))
          if (!hasMatch) return false
        }
        return true
      })
      return p
    }

    // Por defecto: usar by_game_timestamp que nos permite acotar por since_ms de forma eficiente
    let q = ctx.db.query('messages')
      .withIndex('by_game_timestamp', q => {
        const range = q.eq('game_id', game_id)
        return since_ms !== undefined ? range.gte('timestamp', since_ms / 1000) : range
      })
      .order('desc')

    const p = await q.paginate(paginationOpts)

    // Filtrado en memoria para criterios secundarios
    p.page = p.page.filter(msg => {
      if (!include_discarded && msg.discarded) return false
      if (source_types && source_types.length > 0 && !source_types.includes(msg.source_type)) return false
      if (low_confidence !== undefined && msg.low_confidence !== low_confidence) return false
      if (labels && labels.length > 0) {
        const hasMatch = (msg.human_labels ?? msg.labels ?? []).some((l: string) => labels.includes(l))
        if (!hasMatch) return false
      }
      return true
    })
    return p
  },
})

export const listLowConfidence = query({
  args: { game_id: v.number() },
  returns: v.object({ items: v.array(v.any()), capped: v.boolean() }),
  handler: async (ctx, { game_id }) => {
    await requireGameAccess(ctx, game_id)
    const CAP = 1000
    const results = await ctx.db.query('messages')
      .withIndex('by_low_confidence', q => q.eq('low_confidence', true).eq('game_id', game_id))
      .order('desc').take(CAP + 1)

    // Filtrar descartados
    const items = results.filter(m => !m.discarded)
    return { items: items.slice(0, CAP), capped: results.length > CAP }
  },
})
export const messageStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  returns: v.object({
    total: v.number(),
    low_confidence: v.number(),
    by_source: v.object({
      discord: v.number(),
      steam: v.number(),
      reddit: v.number(),
    }),
  }),
  handler: async (ctx, { game_id, since_ms }) => {
    await requireGameAccess(ctx, game_id)

    // Cap de seguridad (Audit A8/A7 pattern)
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_game_timestamp', (q) => q.eq('game_id', game_id))
      .take(5000)

    const filtered = since_ms
      ? messages.filter((m) => m.timestamp * 1000 >= since_ms)
      : messages

    const lowConf = filtered.filter((m) => m.low_confidence && !m.discarded)
    const discord = filtered.filter((m) => m.source_type === 'discord')
    const steam = filtered.filter((m) => m.source_type === 'steam')
    const reddit = filtered.filter((m) => m.source_type === 'reddit')

    return {
      total: filtered.length,
      low_confidence: lowConf.length,
      by_source: {
        discord: discord.length,
        steam: steam.length,
        reddit: reddit.length,
      },
    }
  },
})

export const labelStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  returns: v.array(v.object({
    label: v.string(),
    count: v.number(),
    pct: v.number(),
  })),
  handler: async (ctx, { game_id, since_ms }) => {
    await requireGameAccess(ctx, game_id)

    let q = ctx.db.query('messages')
      .withIndex('by_game_timestamp', q => q.eq('game_id', game_id))
    
    // Cap de seguridad (Audit A8)
    const messages = await q.take(5000)
    const filtered = since_ms 
      ? messages.filter(m => m.timestamp * 1000 >= since_ms)
      : messages

    const stats: Record<string, number> = {}
    let total = 0
    for (const msg of filtered) {
      // Usar human_labels si existen, si no labels de ML
      for (const label of (msg.human_labels ?? msg.labels ?? [])) {
        stats[label] = (stats[label] || 0) + 1
        total++
      }
    }

    return Object.entries(stats).map(([label, count]) => ({
      label,
      count,
      pct: total > 0 ? Math.round((count / total) * 100) : 0,
    }))
  },
})

export const getChunksForMessage = query({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const msg = await ctx.db.get("messages", messageId)
    if (!msg) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, msg.game_id)

    const chunks = await ctx.db
      .query('chunks')
      .withIndex('by_message', (q) => q.eq('message_id', messageId))
      .take(500)

    // Ordenar y omitir embeddings pesados (Audit A4)
    return chunks
      .sort((a, b) => (a.chunk_index ?? 0) - (b.chunk_index ?? 0))
      .map(({ embedding, ...rest }) => rest)
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const labelMessage = mutation({
  args: { 
    messageId: v.id('messages'), 
    human_labels: v.array(v.string()) 
  },
  handler: async (ctx, { messageId, human_labels }) => {
    const userId = await requireAuth(ctx)
    const msg = await ctx.db.get("messages", messageId)
    if (!msg) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, msg.game_id)

    await ctx.db.patch("messages", messageId, {
      human_labels,
      reviewed_by: userId,
      reviewed_at: Date.now(),
      low_confidence: false,
      // NO sobreescribimos 'labels' para mantener trazabilidad (Audit M1)
    })
  },
})

export const discardMessage = mutation({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const msg = await ctx.db.get("messages", messageId)
    if (!msg) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, msg.game_id)

    await ctx.db.patch("messages", messageId, {
      low_confidence: false,
      discarded: true,
    })
  },
})

/**
 * Inserción atómica de batches de mensajes.
 * Realiza deduplicación y denormalización de etiquetas.
 */
export const insertBatchInternal = internalMutation({
  args: { items: v.array(v.any()) },
  handler: async (ctx, { items }) => {
    let count = 0
    const newChunks = []

    for (const item of items) {
      // Deduplicación basada en el índice by_source
      const existing = await ctx.db.query('messages')
        .withIndex('by_source', q => q.eq('source_type', item.source_type).eq('source_id', item.source_id))     
        .first()

      if (existing) continue

      // Inserción del mensaje padre
      const messageId = await ctx.db.insert('messages', {
        ...item.message,
        source_type: item.source_type,
        source_id: item.source_id,
        game_id: item.game_id,
        timestamp: item.timestamp,
        labels: Array.from(new Set(item.chunks.flatMap((c: any) => c.labels))),
      })

      // Inserción de los chunks asociados
      for (const chunk of item.chunks) {
        const chunkId = await ctx.db.insert('chunks', {
          ...chunk,
          message_id: messageId,
          game_id: item.game_id,
        })
        newChunks.push({
          ...chunk,
          _id: chunkId,
          message_id: messageId,
        })
      }      count++
    }
    return { count, newChunks }
  },
})

export const fetchByIds = internalQuery({
  args: { ids: v.array(v.id('messages')) },
  handler: async (ctx, { ids }) => {
    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get("messages", id)
      if (doc) results.push(doc)
    }
    return results
  },
})
