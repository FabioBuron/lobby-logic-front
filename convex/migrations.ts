import { internalMutation } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'
import { onMessageInserted } from './aggregateSync'

/**
 * Pobla los aggregates a partir de los mensajes existentes.
 * Paginado para no exceder límites de transacción.
 *
 * Lanzar UNA VEZ desde el dashboard de Convex tras desplegar:
 *   Functions → migrations:backfillAggregates → Run (sin args)
 *
 * Se reagenda automáticamente hasta terminar.
 */
export const backfillAggregates = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    processed: v.optional(v.number()),
  },
  handler: async (ctx, { cursor, processed }) => {
    const PAGE = 200
    const totalSoFar = processed ?? 0

    const page = await ctx.db
      .query('messages')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    for (const msg of page.page) {
      // Idempotente: insertIfDoesNotExist se usa internamente para labels.
      // Para el resto, si ya está, .insert lanza error — usamos try/catch
      // para que el backfill se pueda re-ejecutar sin romper.
      try {
        await onMessageInserted(ctx, msg)
      } catch (e) {
        // ya estaba en el aggregate — seguir
      }
    }

    const newTotal = totalSoFar + page.page.length
    console.log(`[backfillAggregates] procesados ${newTotal} mensajes`)

    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.migrations.backfillAggregates, {
        cursor: page.continueCursor,
        processed: newTotal,
      })
    } else {
      console.log(`[backfillAggregates] COMPLETADO. Total: ${newTotal} mensajes.`)
    }
  },
})

/**
 * Copia los embeddings de chunks viejos a chunk_vectors.
 * Lanzar tras el Despliegue A. Idempotente.
 *
 * Tras completarse, proceder al Despliegue B (search.ts apuntando a chunk_vectors).
 */
export const backfillChunkVectors = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    processed: v.optional(v.number()),
    copied: v.optional(v.number()),
  },
  handler: async (ctx, { cursor, processed, copied }) => {
    const PAGE = 100
    const totalSoFar = processed ?? 0
    const copiedSoFar = copied ?? 0

    const page = await ctx.db
      .query('chunks')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    let copiedThisBatch = 0
    for (const chunk of page.page) {
      if (!chunk.embedding) continue

      // ¿ya está en chunk_vectors?
      const existing = await ctx.db
        .query('chunk_vectors')
        .withIndex('by_chunk', (q: any) => q.eq('chunk_id', chunk._id))
        .first()

      if (existing) continue

      await ctx.db.insert('chunk_vectors', {
        chunk_id: chunk._id,
        message_id: chunk.message_id,
        game_id: chunk.game_id,
        labels: chunk.labels,
        embedding: chunk.embedding,
      })
      copiedThisBatch++
    }

    const newTotal = totalSoFar + page.page.length
    const newCopied = copiedSoFar + copiedThisBatch
    console.log(
      `[backfillChunkVectors] procesados ${newTotal} chunks, ` +
      `copiados ${newCopied} a chunk_vectors`,
    )

    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.migrations.backfillChunkVectors, {
        cursor: page.continueCursor,
        processed: newTotal,
        copied: newCopied,
      })
    } else {
      console.log(
        `[backfillChunkVectors] COMPLETADO. Total: ${newTotal} chunks, ` +
        `${newCopied} copiados.`,
      )
    }
  },
})
