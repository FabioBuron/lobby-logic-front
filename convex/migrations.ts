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
    for (const chunk of page.page as any[]) {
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

/**
 * Borra el campo embedding de los chunks viejos que ya fueron copiados a chunk_vectors.
 * Lanzar tras verificar que search.ts funciona correctamente con chunk_vectors.
 */
export const stripChunkEmbeddings = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    processed: v.optional(v.number()),
    stripped: v.optional(v.number()),
  },
  handler: async (ctx, { cursor, processed, stripped }) => {
    const PAGE = 100
    const totalSoFar = processed ?? 0
    const strippedSoFar = stripped ?? 0

    const page = await ctx.db
      .query('chunks')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    let strippedThisBatch = 0
    for (const chunk of page.page as any[]) {
      if (!chunk.embedding) continue

      // Verificar que existe en chunk_vectors antes de borrar el embedding
      const vec = await ctx.db
        .query('chunk_vectors')
        .withIndex('by_chunk', (q: any) => q.eq('chunk_id', chunk._id))
        .first()

      if (!vec) {
        console.warn(`[stripChunkEmbeddings] chunk ${chunk._id} no tiene chunk_vector — saltando`)
        continue
      }

      await ctx.db.patch(chunk._id, { embedding: undefined } as any)
      strippedThisBatch++
    }

    const newTotal = totalSoFar + page.page.length
    const newStripped = strippedSoFar + strippedThisBatch
    console.log(
      `[stripChunkEmbeddings] procesados ${newTotal} chunks, ` +
      `embeddings strippeados ${newStripped}`,
    )

    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.migrations.stripChunkEmbeddings, {
        cursor: page.continueCursor,
        processed: newTotal,
        stripped: newStripped,
      })
    } else {
      console.log(
        `[stripChunkEmbeddings] COMPLETADO. Total: ${newTotal} chunks, ` +
        `${newStripped} strippeados.`,
      )
    }
  },
})

/**
 * Pobla la tabla game_stats a partir de los mensajes existentes.
 * Lanzar UNA VEZ desde el dashboard de Convex tras desplegar:
 *   Functions → migrations:backfillGameStats → Run (sin args)
 *
 * Idempotente: si ya existe un registro para ese game_id, lo salta.
 */
export const backfillGameStats = internalMutation({
  args: {},
  handler: async (ctx) => {
    const games = await ctx.db.query('games').collect()

    for (const game of games) {
      const exists = await ctx.db
        .query('game_stats')
        .withIndex('by_game', q => q.eq('game_id', game.numeric_id))
        .first()
      if (exists) {
        console.log(`game_id=${game.numeric_id} ya tiene stats, saltando`)
        continue
      }

      const all = await ctx.db
        .query('messages')
        .withIndex('by_game_timestamp', q => q.eq('game_id', game.numeric_id))
        .collect()

      const active = all.filter(m => !m.discarded)

      const labelCounts: Record<string, number> = {}
      for (const m of active) {
        for (const l of (m.human_labels ?? m.labels ?? [])) {
          labelCounts[l] = (labelCounts[l] ?? 0) + 1
        }
      }

      await ctx.db.insert('game_stats', {
        game_id:        game.numeric_id,
        total:          active.length,
        low_confidence: active.filter(m => m.low_confidence).length,
        discord:        active.filter(m => m.source_type === 'discord').length,
        steam:          active.filter(m => m.source_type === 'steam').length,
        reddit:         active.filter(m => m.source_type === 'reddit').length,
        label_counts:   JSON.stringify(labelCounts),
        updated_at:     Date.now(),
      })

      console.log(`game_id=${game.numeric_id}: ${active.length} mensajes indexados`)
    }

    return { done: games.length }
  },
})
