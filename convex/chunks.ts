import { internalQuery } from './_generated/server'
import { v } from 'convex/values'

export const fetchByIds = internalQuery({
  args: { ids: v.array(v.id('chunks')) },
  handler: async (ctx, { ids }) => {
    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get(id)
      if (doc) {
        // Stripping embedding por si todavía no ha pasado el Despliegue C
        const { embedding: _e, ...rest } = doc as any
        results.push(rest)
      }
    }
    return results
  },
})

export const fetchById = internalQuery({
  args: { id: v.id('chunks') },
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get(id)
    if (!doc) return null
    const { embedding: _e, ...rest } = doc as any
    return rest
  },
})

/**
 * Recibe IDs de chunk_vectors y devuelve los chunks correspondientes
 * con su _score. Usado por search.ts después de un vectorSearch.
 */
export const fetchByVectorIdsWithSource = internalQuery({
  args: { vectorIds: v.array(v.id('chunk_vectors')) },
  handler: async (ctx, { vectorIds }) => {
    const out: { vectorId: any; chunk: any }[] = []
    for (const vid of vectorIds) {
      const vec = await ctx.db.get(vid)
      if (!vec) continue
      const chunk = await ctx.db.get(vec.chunk_id)
      if (!chunk) continue
      const { embedding: _e, ...rest } = chunk as any
      out.push({ vectorId: vid, chunk: rest })
    }
    return out
  },
})
