import { internalQuery } from './_generated/server'
import { v } from 'convex/values'

export const fetchByIds = internalQuery({
  args: { ids: v.array(v.id('chunks')) },
  handler: async (ctx, { ids }) => {
    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get(id)
      if (doc) results.push(doc)
    }
    return results
  },
})

export const fetchById = internalQuery({
  args: { id: v.id('chunks') },
  handler: async (ctx, { id }) => ctx.db.get(id),
})

/**
 * Recibe IDs de chunk_vectors y devuelve los chunks correspondientes
 * con su _score. Usado por search.ts después de un vectorSearch.
 */
export const fetchByVectorIdsWithSource = internalQuery({
  args: { vectorIds: v.array(v.id('chunk_vectors')) },
  handler: async (ctx, { vectorIds }) => {
    const out: { vectorId: any; chunk: any; embedding: number[] }[] = []
    for (const vid of vectorIds) {
      const vec = await ctx.db.get(vid)
      if (!vec) continue
      const chunk = await ctx.db.get(vec.chunk_id)
      if (!chunk) continue
      out.push({ vectorId: vid, chunk, embedding: vec.embedding })
    }
    return out
  },
})
