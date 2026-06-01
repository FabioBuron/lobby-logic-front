import { mutation, internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'

/**
 * Update the running mean embedding vector for a game.
 * Uses the incremental mean formula to avoid recomputing from scratch:
 *   new_mean[i] = old_mean[i] + (batch_sum[i] - batch_size * old_mean[i]) / new_count
 */
export const updateRunningMean = internalMutation({
  args: {
    game_id: v.number(),
    batch_vectors: v.array(v.array(v.float64())),
  },
  handler: async (ctx, { game_id, batch_vectors }) => {
    if (batch_vectors.length === 0) return

    const batchSize = batch_vectors.length
    const dims = batch_vectors[0].length

    // Compute batch sum per dimension
    const batchSum = new Float64Array(dims)
    for (const vec of batch_vectors) {
      for (let i = 0; i < dims; i++) {
        batchSum[i] += vec[i]
      }
    }

    const existing = await ctx.db
      .query('embedding_stats')
      .withIndex('by_game', (q: any) => q.eq('game_id', game_id))
      .first()

    if (!existing) {
      // First batch: mean = average of batch vectors
      const meanVector = Array.from(batchSum, (s) => s / batchSize)
      await ctx.db.insert('embedding_stats', {
        game_id,
        mean_vector: meanVector,
        count: batchSize,
        updated_at: Date.now(),
      })
    } else {
      // Incremental update
      const oldCount = existing.count
      const newCount = oldCount + batchSize
      const oldMean = existing.mean_vector

      const newMean = new Array(dims)
      for (let i = 0; i < dims; i++) {
        newMean[i] = oldMean[i] + (batchSum[i] - batchSize * oldMean[i]) / newCount
      }

      await ctx.db.patch(existing._id, {
        mean_vector: newMean,
        count: newCount,
        updated_at: Date.now(),
      })
    }
  },
})

/**
 * Get the mean embedding vector for a game.
 * Returns the mean_vector array or null if no stats exist yet.
 */
export const getMeanVector = internalQuery({
  args: {
    game_id: v.number(),
  },
  handler: async (ctx, { game_id }) => {
    const stats = await ctx.db
      .query('embedding_stats')
      .withIndex('by_game', (q: any) => q.eq('game_id', game_id))
      .first()

    return stats?.mean_vector ?? null
  },
})

/**
 * Backfill the mean vectors for all existing games based on their historical chunk_vectors.
 * This runs as a public mutation to initialize the database stats.
 */
export const backfillMeanVectors = mutation({
  args: {},
  handler: async (ctx) => {
    // Tomar todos los vectores de chunk_vectors de forma segura
    const allVectors = await ctx.db.query('chunk_vectors').take(10000)

    // Agrupar por game_id
    const groups = new Map<number, number[][]>()
    for (const v of allVectors) {
      if (!groups.has(v.game_id)) {
        groups.set(v.game_id, [])
      }
      groups.get(v.game_id)!.push(v.embedding)
    }

    // Calcular y guardar la media para cada juego
    for (const [gameId, vectors] of groups.entries()) {
      if (vectors.length === 0) continue
      const dims = vectors[0].length
      const sum = new Float64Array(dims)

      for (const vec of vectors) {
        for (let i = 0; i < dims; i++) {
          sum[i] += vec[i]
        }
      }

      const meanVector = Array.from(sum, (s) => s / vectors.length)

      const existing = await ctx.db
        .query('embedding_stats')
        .withIndex('by_game', (q: any) => q.eq('game_id', gameId))
        .first()

      if (existing) {
        await ctx.db.patch(existing._id, {
          mean_vector: meanVector,
          count: vectors.length,
          updated_at: Date.now(),
        })
      } else {
        await ctx.db.insert('embedding_stats', {
          game_id: gameId,
          mean_vector: meanVector,
          count: vectors.length,
          updated_at: Date.now(),
        })
      }
    }
  },
})
