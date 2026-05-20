import { action } from './_generated/server'
import { v } from 'convex/values'
import { internal } from './_generated/api'

export const semanticSearch = action({
  args: {
    query_vector: v.array(v.float64()),
    game_id: v.number(),
    limit: v.optional(v.number()),
    min_score: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ chunks: any[], messages: any[] }> => {
    const { query_vector, game_id } = args
    const safeLimit = Math.min(Math.max(Math.trunc(args.limit ?? 10), 1), 50)
    const safeMinScore = Math.min(Math.max(args.min_score ?? 0.5, 0), 1)

    if (query_vector.length !== 768) {
      throw new Error('Vector de busqueda invalido')
    }

    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error('No autenticado')
    const game = await ctx.runQuery(internal.games.getByNumericIdInternal, { numeric_id: game_id })
    if (!game || game.owner_id !== identity.subject) throw new Error('Sin permisos')

    // 1. Busqueda vectorial sobre chunks
    const results = await ctx.vectorSearch('chunks', 'by_embedding', {
      vector: query_vector,
      filter: (q) => q.eq('game_id', game_id),
      limit: safeLimit,
    })

    if (results.length === 0) return { chunks: [], messages: [] }

    // 2. Filtrar por score minimo
    const filtered = results.filter((r) => r._score >= safeMinScore)
    if (filtered.length === 0) return { chunks: [], messages: [] }

    // 3. Hidratar chunks y obtener mensajes asociados
    const chunkIds = filtered.map((r) => r._id)
    const chunks = await ctx.runQuery(internal.chunks.fetchByIds, { ids: chunkIds })
    
    // Obtener mensajes únicos
    const messageIds = Array.from(new Set(chunks.map((c) => c.message_id)))
    const messages = await ctx.runQuery(internal.messages.fetchByIds, { ids: messageIds })

    const msgIndex = new Map(messages.map((m) => [m._id, m]))
    const scoreById = new Map(filtered.map(r => [r._id, r._score]))

    return {
      chunks: chunks.map((c) => ({
        chunk_id: c._id,
        chunk_text: c.chunk_text,
        score: scoreById.get(c._id) ?? 0,
        labels: c.labels,
        confidence_scores: c.confidence_scores,
        cache_hit: c.cache_hit,
        message: msgIndex.get(c.message_id) ?? null,
      })),
      messages,
    }
  },
})
