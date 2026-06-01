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
    const safeMinScore = Math.min(Math.max(args.min_score ?? 0.35, 0), 1)

    if (query_vector.length !== 768) {
      throw new Error('Vector de busqueda invalido')
    }

    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error('No autenticado')
    const game = await ctx.runQuery(internal.games.getByNumericIdInternal, { numeric_id: game_id })
    const ownerIds = new Set([identity.tokenIdentifier, identity.subject])
    if (!game || !ownerIds.has(game.owner_id)) throw new Error('Sin permisos')

    // 1. Búsqueda vectorial sobre chunk_vectors (no chunks)
    // Traemos más candidatos para poder reordenar y filtrar usando similitud centrada (mean centering)
    const results = await ctx.vectorSearch('chunk_vectors', 'by_embedding', {
      vector: query_vector,
      filter: (q) => q.eq('game_id', game_id),
      limit: Math.max(safeLimit * 3, 30),
    })

    if (results.length === 0) return { chunks: [], messages: [] }

    // Fetch mean vector for this game for anisotropy mitigation (mean centering)
    const meanVector = await ctx.runQuery(internal.embeddingStats.getMeanVector, { game_id })

    // 2. Hidratar y recuperar los embeddings originales de los vectores
    const vectorIds = results.map((r) => r._id)
    const enrichedChunks = await ctx.runQuery(internal.chunks.fetchByVectorIdsWithSource, {
      vectorIds,
    })

    // 3. Recalcular scores usando similitud coseno centrada y ordenar
    const scoredChunks = enrichedChunks
      .map((c: any) => {
        const sim = centeredCosineSimilarity(query_vector, c.embedding, meanVector)
        return {
          ...c,
          sim,
        }
      })
      .filter((c: any) => c.sim >= safeMinScore)
      .sort((a: any, b: any) => b.sim - a.sim)
      .slice(0, safeLimit)

    if (scoredChunks.length === 0) return { chunks: [], messages: [] }

    const messageIds = Array.from(new Set(scoredChunks.map((c: any) => c.chunk.message_id)))
    const messages = await ctx.runQuery(internal.messages.fetchByIds, { ids: messageIds })
    const msgIndex = new Map(messages.map((m: any) => [m._id, m]))

    return {
      chunks: scoredChunks.map((c: any) => ({
        chunk_id: c.chunk._id,
        chunk_text: c.chunk.chunk_text,
        score: c.sim,
        labels: c.chunk.labels,
        confidence_scores: c.chunk.confidence_scores,
        cache_hit: c.chunk.cache_hit,
        message: msgIndex.get(c.chunk.message_id) ?? null,
      })),
      messages,
    }
  },
})

// ─── Utilidades Matemáticas ───────────────────────────────────────────────────

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  let dotProduct = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i]
    normA += vecA[i] * vecA[i]
    normB += vecB[i] * vecB[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom === 0 ? 0 : dotProduct / denom
}

function centeredCosineSimilarity(vecA: number[], vecB: number[], mean: number[] | null): number {
  if (!mean) return cosineSimilarity(vecA, vecB)
  const a = vecA.map((v, i) => v - mean[i])
  const b = vecB.map((v, i) => v - mean[i])
  return cosineSimilarity(a, b)
}
