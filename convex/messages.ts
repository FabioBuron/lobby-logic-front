import { mutation, query, internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'
import { paginationOptsValidator } from 'convex/server'
import { Id } from './_generated/dataModel'

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const fetchById = query({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id)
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
    messageId: v.optional(v.string()), // para enfocar un mensaje concreto
  },
  handler: async (ctx, args) => {
    const { game_id, paginationOpts, source_types, since_ms, low_confidence, labels, messageId } = args
    
    // Si queremos enfocar un mensaje concreto, nos aseguramos de que salga primero o ajustamos la query
    // Por simplicidad en MVP, solo filtramos
    
    let q = ctx.db.query('messages')
      .withIndex('by_game_timestamp', q => q.eq('game_id', game_id))
      .order('desc')

    const p = await q.paginate(paginationOpts)

    // Filtrado en memoria para criterios secundarios (Convex soporta filtros básicos pero 
    // para lógica compleja de arrays o tiempo dinámico a veces es mejor filtrar en action/query)
    p.page = p.page.filter(msg => {
      // Filtro de plataforma
      if (source_types && source_types.length > 0 && !source_types.includes(msg.source_type)) {
        return false
      }
      // Filtro de fecha
      if (since_ms && msg.timestamp * 1000 < since_ms) {
        return false
      }
      // Filtro de revisión
      if (low_confidence !== undefined && msg.low_confidence !== low_confidence) {
        return false
      }
      // Filtro de etiquetas (OR logic: si tiene cualquiera de las seleccionadas)
      if (labels && labels.length > 0) {
        const hasMatch = (msg.labels ?? []).some(l => labels.includes(l))
        if (!hasMatch) return false
      }
      return true
    })

    return p
  },
})

export const listLowConfidence = query({
  args: { game_id: v.number() },
  handler: async (ctx, { game_id }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []

    return await ctx.db
      .query('messages')
      .withIndex('by_low_confidence', (q) => q.eq('low_confidence', true).eq('game_id', game_id))
      .order('desc')
      .collect()
  },
})

export const messageStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  handler: async (ctx, { game_id, since_ms }) => {
    const all = await ctx.db
      .query('messages')
      .withIndex('by_game_timestamp', (q) => q.eq('game_id', game_id))
      .collect()

    const filtered = since_ms
      ? all.filter((m) => m.timestamp * 1000 >= since_ms)
      : all

    const lowConf = filtered.filter((m) => m.low_confidence)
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
  handler: async (ctx, { game_id, since_ms }) => {
    let q = ctx.db.query('messages')
      .withIndex('by_game_timestamp', q => q.eq('game_id', game_id))
    
    const messages = await q.collect()
    const filtered = since_ms 
      ? messages.filter(m => m.timestamp * 1000 >= since_ms)
      : messages

    const stats: Record<string, number> = {}
    let total = 0
    for (const msg of filtered) {
      for (const label of (msg.labels ?? [])) {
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
    return await ctx.db
      .query('chunks')
      .withIndex('by_message', (q) => q.eq('message_id', messageId))
      .collect()
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const labelMessage = mutation({
  args: { 
    messageId: v.id('messages'), 
    human_labels: v.array(v.string()) 
  },
  handler: async (ctx, { messageId, human_labels }) => {
    await ctx.db.patch(messageId, {
      human_labels,
      low_confidence: false,
      labels: human_labels, // Actualizamos etiquetas denormalizadas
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
        .unique()

      if (existing) continue

      // Inserción del mensaje padre
      const messageId = await ctx.db.insert('messages', {
        ...item.message_data,
        game_id: item.game_id,
        timestamp: item.timestamp,
        low_confidence: item.chunks.some((c: any) => c.low_confidence),
        labels: Array.from(new Set(item.chunks.flatMap((c: any) => c.labels))),
      })

      // Inserción de los chunks asociados
      for (const chunk of item.chunks) {
        const chunkId = await ctx.db.insert('chunks', {
          ...chunk,
          message_id: messageId,
          game_id: item.game_id,
        })
        newChunks.push({ ...chunk, _id: chunkId })
      }
      count++
    }
    return { count, newChunks }
  },
})

export const fetchByIds = internalQuery({
  args: { ids: v.array(v.id('messages')) },
  handler: async (ctx, { ids }) => {
    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get(id)
      if (doc) results.push(doc)
    }
    return results
  },
})
