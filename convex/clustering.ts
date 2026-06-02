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

  const slice = filtered.slice(0, limit)

  // Resolver chunk_text desde chunks (campo necesario para el endpoint HTTP) en paralelo
  const chunks = await Promise.all(slice.map((vec: any) => ctx.db.get(vec.chunk_id)))

  const result = []
  for (let i = 0; i < slice.length; i++) {
    const vec = slice[i]
    const chunk = chunks[i]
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
