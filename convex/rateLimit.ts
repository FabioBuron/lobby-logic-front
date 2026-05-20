import { mutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Consume un token del rate limit para una clave dada.
 * Si el periodo ha expirado, resetea el contador.
 */
export const consume = mutation({
  args: { 
    key: v.string(), 
    limit: v.number(), 
    windowMs: v.number() 
  },
  returns: v.object({ 
    success: v.boolean(), 
    remaining: v.number() 
  }),
  handler: async (ctx, { key, limit, windowMs }) => {
    const now = Date.now();
    
    const existing = await ctx.db
      .query("rate_limits")
      .withIndex("by_key", (q) => q.eq("key", key))
      .first();

    // Si no existe o el tiempo de reset ya pasó, iniciamos un nuevo periodo
    if (!existing || now > existing.reset_at) {
      const resetAt = now + windowMs;
      if (existing) {
        await ctx.db.patch(existing._id, { 
          count: 1, 
          reset_at: resetAt 
        });
      } else {
        await ctx.db.insert("rate_limits", { 
          key, 
          count: 1, 
          reset_at: resetAt 
        });
      }
      return { success: true, remaining: limit - 1 };
    }

    // Si ya superó el límite, denegar
    if (existing.count >= limit) {
      return { success: false, remaining: 0 };
    }

    // Incrementar contador
    await ctx.db.patch(existing._id, { 
      count: existing.count + 1 
    });
    
    return { 
      success: true, 
      remaining: limit - (existing.count + 1) 
    };
  },
});
