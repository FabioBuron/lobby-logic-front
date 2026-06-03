/**
 * backfill.ts — One-off backfill for low_confidence on existing chunks.
 *
 * Mirrors label_core.py::resolve_chunk_labels with the same thresholds.
 * Run via:  pnpm convex run --env-file .env.prod backfill:backfillLowConfidence
 *
 * Delete this file once the backfill is complete.
 */
import { internalMutation } from './_generated/server'
import { v } from 'convex/values'

// ── Same thresholds as label_core.py::MMBERT_THRESHOLDS ──────────────────────
const THRESHOLDS: Record<string, number> = {
  Bug: 0.77,
  Balance: 0.61,
  Criticism: 0.47,
  Suggestion: 0.54,
  Appreciation: 0.78,
  Performance: 0.76,
  Junk: 0.68,
  Generic: 0.65,
}
const SUM_ACTIVE_THRESHOLD = 2.2

function resolveChunkLabels(scores: Record<string, number>): {
  labels: string[]
  low_confidence: boolean
  low_confidence_reason: string | undefined
} {
  const active = Object.entries(scores)
    .filter(([lbl, p]) => p >= (THRESHOLDS[lbl] ?? 0.5))
    .sort((a, b) => b[1] - a[1])

  const activeSum = active.reduce((sum, [_, p]) => sum + p, 0)

  if (activeSum > SUM_ACTIVE_THRESHOLD) {
    return { labels: [], low_confidence: true, low_confidence_reason: 'over_activation' }
  }
  if (active.length === 0) {
    return { labels: [], low_confidence: true, low_confidence_reason: 'below_threshold' }
  }
  return {
    labels: active.slice(0, 3).map(([lbl]) => lbl),
    low_confidence: false,
    low_confidence_reason: undefined,
  }
}


export const backfillLowConfidence = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.object({
    patched: v.number(),
    skipped: v.number(),
    nextCursor: v.optional(v.string()),
    done: v.boolean(),
  }),
  handler: async (ctx, { cursor }) => {
    const PAGE = 100
    const page = await ctx.db
      .query('chunks')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    let patched = 0
    let skipped = 0

    for (const chunk of page.page) {
      const scores = chunk.confidence_scores as Record<string, number> | undefined
      if (!scores || Object.keys(scores).length === 0) {
        skipped++
        continue
      }

      const { labels, low_confidence, low_confidence_reason } = resolveChunkLabels(scores)

      // Skip if already correct
      if (
        chunk.low_confidence === low_confidence &&
        chunk.low_confidence_reason === low_confidence_reason
      ) {
        skipped++
        continue
      }

      const patch: Record<string, unknown> = { labels, low_confidence }
      if (low_confidence_reason !== undefined) {
        patch.low_confidence_reason = low_confidence_reason
      }
      await ctx.db.patch(chunk._id, patch)
      patched++
    }

    return {
      patched,
      skipped,
      nextCursor: page.isDone ? undefined : page.continueCursor,
      done: page.isDone,
    }
  },
})

export const backfillMessagesLowConfidence = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.object({
    patched: v.number(),
    skipped: v.number(),
    nextCursor: v.optional(v.string()),
    done: v.boolean(),
  }),
  handler: async (ctx, { cursor }) => {
    const PAGE = 100
    const page = await ctx.db
      .query('messages')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    let patched = 0
    let skipped = 0

    for (const message of page.page) {
      const chunks = await ctx.db
        .query('chunks')
        .withIndex('by_message', (q) => q.eq('message_id', message._id))
        .collect()

      const hasLowConfidenceChunk = chunks.some((c) => c.low_confidence === true)

      if (message.low_confidence === hasLowConfidenceChunk) {
        skipped++
        continue
      }

      await ctx.db.patch(message._id, {
        low_confidence: hasLowConfidenceChunk,
      })
      patched++
    }

    return {
      patched,
      skipped,
      nextCursor: page.isDone ? undefined : page.continueCursor,
      done: page.isDone,
    }
  },
})

export const backfillChunkVectorsLabels = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.object({
    patched: v.number(),
    skipped: v.number(),
    nextCursor: v.optional(v.string()),
    done: v.boolean(),
  }),
  handler: async (ctx, { cursor }) => {
    const PAGE = 100
    const page = await ctx.db
      .query('chunks')
      .paginate({ cursor: cursor ?? null, numItems: PAGE })

    let patched = 0
    let skipped = 0

    for (const chunk of page.page) {
      const vector = await ctx.db
        .query('chunk_vectors')
        .withIndex('by_chunk', (q) => q.eq('chunk_id', chunk._id))
        .unique()

      if (!vector) {
        skipped++
        continue
      }

      const chunkLabelsSorted = [...chunk.labels].sort().join(',')
      const vectorLabelsSorted = [...vector.labels].sort().join(',')

      if (chunkLabelsSorted === vectorLabelsSorted) {
        skipped++
        continue
      }

      await ctx.db.patch(vector._id, {
        labels: chunk.labels,
      })
      patched++
    }

    return {
      patched,
      skipped,
      nextCursor: page.isDone ? undefined : page.continueCursor,
      done: page.isDone,
    }
  },
})


