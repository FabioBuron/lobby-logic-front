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
