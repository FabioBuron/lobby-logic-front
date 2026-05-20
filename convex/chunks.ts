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

    export const getById = internalQuery({
    args: { id: v.id('chunks') },
    handler: async (ctx, { id }) => {
    return await ctx.db.get(id)
    },
    })
