import { internalQuery } from './_generated/server'
import { v } from 'convex/values'

export const getChunkEmbeddingsHandler = async (
  ctx: any,
  { game_id, label_filter, limit }: { game_id: number; label_filter?: string; limit: number },
) => {
  // Leemos de chunk_vectors de forma 100% indexada y eficiente por game_id
  const allVectors = await ctx.db
    .query('chunk_vectors')
    .withIndex('by_game', (q: any) => q.eq('game_id', game_id))
    .take(label_filter ? limit * 4 : limit)

  const filtered = label_filter
    ? allVectors.filter((v: any) => v.labels.includes(label_filter))
    : allVectors

  // Resolver chunk_text desde chunks (campo necesario para el endpoint HTTP)
  const result = []
  for (const vec of filtered.slice(0, limit)) {
    const chunk = await ctx.db.get(vec.chunk_id)
    if (!chunk) continue
    result.push({
      id: chunk._id,
      chunk_text: chunk.chunk_text,
      message_id: chunk.message_id,
      labels: vec.labels,
      embedding: vec.embedding,
    })
  }
  return result
}

export const getChunkEmbeddings = internalQuery({
  args: {
    game_id: v.number(),
    label_filter: v.optional(v.string()),
    limit: v.number(),
  },
  handler: getChunkEmbeddingsHandler,
})
