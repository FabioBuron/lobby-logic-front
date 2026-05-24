import { internalQuery } from './_generated/server'
import { v } from 'convex/values'

// ─── Query Handler Puro (100% Testeable) ─────────────────────────────────────

export const getChunkEmbeddingsHandler = async (
  ctx: any,
  { game_id, label_filter, limit }: { game_id: number; label_filter?: string; limit: number }
) => {
  // Si hay filtro por etiqueta, tomamos una muestra más grande de la base de datos
  // y aplicamos filtrado por inclusión en memoria, garantizando compatibilidad.
  const allChunks = await ctx.db
    .query('chunks')
    .withIndex('by_game_label', (q: any) => q.eq('game_id', game_id))
    .take(label_filter ? limit * 4 : limit)

  const filtered = label_filter
    ? allChunks.filter((c: any) => c.labels.includes(label_filter))
    : allChunks

  // Devolver los datos mínimos necesarios para DBSCAN
  return filtered.slice(0, limit).map((c: any) => ({
    id: c._id,
    chunk_text: c.chunk_text,
    message_id: c.message_id,
    labels: c.labels,
    embedding: c.embedding,  // 768 floats — necesario para DBSCAN
  }))
}

// ─── Convex Query ────────────────────────────────────────────────────────────

export const getChunkEmbeddings = internalQuery({
  args: {
    game_id: v.number(),
    label_filter: v.optional(v.string()),
    limit: v.number(),
  },
  handler: getChunkEmbeddingsHandler,
})
