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
  handler: async (ctx, args): Promise<{ chunks: any[]; messages: any[] }> => {
    const { query_vector, game_id } = args
    const safeLimit = Math.min(Math.max(Math.trunc(args.limit ?? 10), 1), 50)
    const safeMinScore = Math.min(Math.max(args.min_score ?? 0.5, 0), 1)

    if (query_vector.length !== 768) {
      throw new Error('Vector de busqueda invalido')
    }

    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error('No autenticado')
    const game = await ctx.runQuery(internal.games.getByNumericIdInternal, { numeric_id: game_id })
    const ownerIds = new Set([identity.tokenIdentifier, identity.subject])
    if (!game || !ownerIds.has(game.owner_id)) throw new Error('Sin permisos')

    // 1. Búsqueda vectorial sobre chunk_vectors (no chunks)
    const results = await ctx.vectorSearch('chunk_vectors', 'by_embedding', {
      vector: query_vector,
      filter: (q) => q.eq('game_id', game_id),
      limit: safeLimit,
    })

    if (results.length === 0) return { chunks: [], messages: [] }

    const filtered = results.filter((r) => r._score >= safeMinScore)
    if (filtered.length === 0) return { chunks: [], messages: [] }

    // 2. Hidratar
    const vectorIds = filtered.map((r) => r._id)
    const scoreByVectorId = new Map(filtered.map((r) => [r._id, r._score]))

    const enrichedChunks = await ctx.runQuery(internal.chunks.fetchByVectorIdsWithSource, {
      vectorIds,
    })

    const messageIds = Array.from(new Set(enrichedChunks.map((c: any) => c.chunk.message_id)))
    const messages = await ctx.runQuery(internal.messages.fetchByIds, { ids: messageIds })
    const msgIndex = new Map(messages.map((m: any) => [m._id, m]))

    return {
      chunks: enrichedChunks.map((c: any) => ({
        chunk_id: c.chunk._id,
        chunk_text: c.chunk.chunk_text,
        score: scoreByVectorId.get(c.vectorId) ?? 0,
        labels: c.chunk.labels,
        confidence_scores: c.chunk.confidence_scores,
        cache_hit: c.chunk.cache_hit,
        message: msgIndex.get(c.chunk.message_id) ?? null,
      })),
      messages,
    }
  },
})
