import { mutation, query, internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'
import { paginationOptsValidator } from 'convex/server'
import { evaluateAlerts } from './alerts'
import { onMessageInserted, onMessageUpdated, onMessageRemoved } from './aggregateSync'
import {
  aggMsgsTotal,
  aggMsgsLowConf,
  aggMsgsDiscord,
  aggMsgsSteam,
  aggMsgsReddit,
  aggMsgsByLabel,
  labelNamespace,
} from './aggregates'

const ingestItem = v.object({
  source_type: v.union(v.literal("discord"), v.literal("steam"), v.literal("reddit")),
  source_id: v.string(),
  game_id: v.number(),
  timestamp: v.number(),
  message: v.object({
    text: v.string(),
    context_json: v.optional(v.string()),
    language: v.optional(v.string()),
    fetched_at: v.number(),
    low_confidence: v.boolean(),
    pipeline_phase: v.number(),
    channel_id: v.optional(v.string()),
    channel_name: v.optional(v.string()),
    guild_id: v.optional(v.string()),
    is_reply: v.optional(v.boolean()),
    reply_to_id: v.optional(v.string()),
    has_attachments: v.optional(v.boolean()),
    app_id: v.optional(v.number()),
    recommended: v.optional(v.boolean()),
    hours_played: v.optional(v.number()),
    score: v.optional(v.number()),
    url: v.optional(v.string()),
    early_access: v.optional(v.boolean()),
    parent_id: v.optional(v.string()),
    reddit_type: v.optional(v.string()),
  }),
  chunks: v.array(v.object({
    chunk_text: v.string(),
    chunk_index: v.number(),
    labels: v.array(v.string()),
    confidence_scores: v.object({
      Bug: v.optional(v.float64()),
      Balance: v.optional(v.float64()),
      Criticism: v.optional(v.float64()),
      Suggestion: v.optional(v.float64()),
      Appreciation: v.optional(v.float64()),
      Performance: v.optional(v.float64()),
      Junk: v.optional(v.float64()),
    }),
    cache_hit: v.boolean(),
    embedding: v.array(v.float64()),
    embedding_method: v.union(v.literal("late"), v.literal("classic")),
  })),
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function requireAuth(ctx: any): Promise<string> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error('No autenticado')
  }
  return identity.subject
}

async function requireGameAccess(ctx: any, game_id: number) {
  const userId = await requireAuth(ctx)
  const game = await ctx.db.query('games')
    .withIndex('by_numeric_id', (q: any) => q.eq('numeric_id', game_id))
    .first()
  if (!game || game.owner_id !== userId) throw new Error('Sin permisos')
  return game
}

export const fetchById = internalQuery({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id)
  },
})

// ─── Queries ──────────────────────────────────────────────────────────────────

// Campos que el feed/review necesitan ver. context_json y otros campos pesados
// se cargan bajo demanda con queries dedicadas si es necesario (Audit A3).
function projectMessage(msg: any) {
  return {
    _id: msg._id,
    _creationTime: msg._creationTime,
    source_type: msg.source_type,
    source_id: msg.source_id,
    game_id: msg.game_id,
    text: msg.text,
    language: msg.language,
    channel_id: msg.channel_id,
    channel_name: msg.channel_name,
    guild_id: msg.guild_id,
    app_id: msg.app_id,
    recommended: msg.recommended,
    hours_played: msg.hours_played,
    score: msg.score,
    url: msg.url,
    timestamp: msg.timestamp,
    low_confidence: msg.low_confidence,
    labels: msg.labels,
    human_labels: msg.human_labels,
    reviewed_by: msg.reviewed_by,
    reviewed_at: msg.reviewed_at,
    discarded: msg.discarded,
    // OMITIDO: context_json, fetched_at, pipeline_phase, is_reply,
    //          reply_to_id, has_attachments, early_access,
    //          parent_id, reddit_type
  }
}
async function hydrateChunks(ctx: any, messageIds: any[]) {
  const result: Record<string, any[]> = {}
  for (const mid of messageIds) {
    const chunks = await ctx.db
      .query('chunks')
      .withIndex('by_message', (q: any) => q.eq('message_id', mid))
      .take(500)
    result[mid] = chunks
      .sort((a: any, b: any) => (a.chunk_index ?? 0) - (b.chunk_index ?? 0))
      .map((c: any) => ({
        _id: c._id,
        chunk_index: c.chunk_index,
        chunk_text: c.chunk_text,
        labels: c.labels,
        confidence_scores: c.confidence_scores,
      }))
  }
  return result
}

export const listMessages = query({
  args: {
    game_id: v.number(),
    paginationOpts: paginationOptsValidator,
    source_types: v.optional(v.array(v.string())),
    since_ms: v.optional(v.number()),
    low_confidence: v.optional(v.boolean()),
    labels: v.optional(v.array(v.string())),
    include_discarded: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const {
      game_id,
      paginationOpts,
      source_types,
      since_ms,
      low_confidence,
      labels,
      include_discarded,
    } = args

    await requireGameAccess(ctx, game_id)

    // Si busca low_confidence, usamos el índice dedicado
    if (low_confidence === true) {
      const p = await ctx.db
        .query('messages')
        .withIndex('by_low_confidence', (q) =>
          q.eq('low_confidence', true).eq('game_id', game_id),
        )
        .order('desc')
        .paginate(paginationOpts)

      p.page = p.page
        .filter((msg) => {
          if (!include_discarded && msg.discarded) return false
          if (since_ms && msg.timestamp * 1000 < since_ms) return false
          if (
            source_types &&
            source_types.length > 0 &&
            !source_types.includes(msg.source_type)
          )
            return false
          if (labels && labels.length > 0) {
            const hasMatch = (msg.human_labels ?? msg.labels ?? []).some(
              (l: string) => labels.includes(l),
            )
            if (!hasMatch) return false
          }
          return true
        })
        .map(projectMessage) as any

      // Pre-hidratar chunks para evitar 50 queries adicionales en el cliente
      const messageIds = p.page.map((m: any) => m._id)
      const chunksByMessage = await hydrateChunks(ctx, messageIds)
      p.page = p.page.map((m: any) => ({
        ...m,
        chunks: chunksByMessage[m._id] ?? [],
      })) as any

      return p
    }

    // Si hay exactamente una fuente, usamos el índice por fuente
    if (source_types?.length === 1) {
      const p = await ctx.db
        .query('messages')
        .withIndex('by_game_source', (q) =>
          q
            .eq('game_id', game_id)
            .eq('source_type', source_types[0] as any),
        )
        .order('desc')
        .paginate(paginationOpts)

      p.page = p.page
        .filter((msg) => {
          if (!include_discarded && msg.discarded) return false
          if (since_ms && msg.timestamp * 1000 < since_ms) return false
          if (
            low_confidence !== undefined &&
            msg.low_confidence !== low_confidence
          )
            return false
          if (labels && labels.length > 0) {
            const hasMatch = (msg.human_labels ?? msg.labels ?? []).some(
              (l: string) => labels.includes(l),
            )
            if (!hasMatch) return false
          }
          return true
        })
        .map(projectMessage) as any

      // Pre-hidratar chunks para evitar 50 queries adicionales en el cliente
      const messageIds = p.page.map((m: any) => m._id)
      const chunksByMessage = await hydrateChunks(ctx, messageIds)
      p.page = p.page.map((m: any) => ({
        ...m,
        chunks: chunksByMessage[m._id] ?? [],
      })) as any

      return p
    }

    // Por defecto: usar by_game_timestamp que nos permite acotar por since_ms de forma eficiente
    let q = ctx.db
      .query('messages')
      .withIndex('by_game_timestamp', (q) => {
        const range = q.eq('game_id', game_id)
        return since_ms !== undefined
          ? range.gte('timestamp', since_ms / 1000)
          : range
      })
      .order('desc')

    const p = await q.paginate(paginationOpts)

    // Filtrado en memoria para criterios secundarios
    p.page = p.page
      .filter((msg) => {
        if (!include_discarded && msg.discarded) return false
        if (
          source_types &&
          source_types.length > 0 &&
          !source_types.includes(msg.source_type)
        )
          return false
        if (
          low_confidence !== undefined &&
          msg.low_confidence !== low_confidence
        )
          return false
        if (labels && labels.length > 0) {
          const hasMatch = (msg.human_labels ?? msg.labels ?? []).some(
            (l: string) => labels.includes(l),
          )
          if (!hasMatch) return false
        }
        return true
      })
      .map(projectMessage) as any

    // Pre-hidratar chunks para evitar 50 queries adicionales en el cliente
    const messageIds = p.page.map((m: any) => m._id)
    const chunksByMessage = await hydrateChunks(ctx, messageIds)
    p.page = p.page.map((m: any) => ({
      ...m,
      chunks: chunksByMessage[m._id] ?? [],
    })) as any

    return p
  },
})

export const listLowConfidence = query({
  args: { game_id: v.number() },
  returns: v.object({ items: v.array(v.any()), capped: v.boolean() }),
  handler: async (ctx, { game_id }) => {
    await requireGameAccess(ctx, game_id)
    const CAP = 1000
    const results = await ctx.db
      .query('messages')
      .withIndex('by_low_confidence', (q) =>
        q.eq('low_confidence', true).eq('game_id', game_id),
      )
      .order('desc')
      .take(CAP + 1)

    // Filtrar descartados y proyectar campos ligeros
    const raw = results.filter((m) => !m.discarded).map(projectMessage)
    return {
      items: raw.slice(0, CAP),
      capped: raw.length > CAP,
    }
  },
})

const ALL_LABELS = ['Bug', 'Balance', 'Criticism', 'Suggestion', 'Appreciation', 'Performance', 'Junk', 'Generic'] as const

export const messageStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  returns: v.object({
    total: v.number(),
    low_confidence: v.number(),
    by_source: v.object({ discord: v.number(), steam: v.number(), reddit: v.number() }),
  }),
  handler: async (ctx, { game_id, since_ms }) => {
    await requireGameAccess(ctx, game_id)

    const bounds = since_ms !== undefined
      ? { lower: { key: since_ms / 1000, inclusive: true } as const }
      : undefined

    const [total, lowConf, discord, steam, reddit] = await Promise.all([
      aggMsgsTotal.count(ctx, { namespace: game_id, bounds }),
      aggMsgsLowConf.count(ctx, { namespace: game_id, bounds }),
      aggMsgsDiscord.count(ctx, { namespace: game_id, bounds }),
      aggMsgsSteam.count(ctx, { namespace: game_id, bounds }),
      aggMsgsReddit.count(ctx, { namespace: game_id, bounds }),
    ])

    return { total, low_confidence: lowConf, by_source: { discord, steam, reddit } }
  },
})

export const labelStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  returns: v.array(v.object({ label: v.string(), count: v.number(), pct: v.number() })),
  handler: async (ctx, { game_id, since_ms }) => {
    await requireGameAccess(ctx, game_id)

    const bounds = since_ms !== undefined
      ? { lower: { key: since_ms / 1000, inclusive: true } as const }
      : undefined

    const counts = await Promise.all(
      ALL_LABELS.map(async (label) => ({
        label,
        count: await aggMsgsByLabel.count(ctx, {
          namespace: labelNamespace(game_id, label),
          bounds,
        }),
      })),
    )

    const total = counts.reduce((acc, c) => acc + c.count, 0)
    return counts
      .filter(c => c.count > 0)
      .sort((a, b) => b.count - a.count)
      .map(({ label, count }) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
  },
})

export const getChunksForMessage = query({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const msg = await ctx.db.get(messageId)
    if (!msg) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, msg.game_id)

    const chunks = await ctx.db
      .query('chunks')
      .withIndex('by_message', (q) => q.eq('message_id', messageId))
      .take(500)

    return chunks.sort((a, b) => (a.chunk_index ?? 0) - (b.chunk_index ?? 0))
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const labelMessage = mutation({
  args: {
    messageId: v.id('messages'),
    human_labels: v.array(v.string()),
  },
  handler: async (ctx, { messageId, human_labels }) => {
    const userId = await requireAuth(ctx)
    const oldDoc = await ctx.db.get(messageId)
    if (!oldDoc) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, oldDoc.game_id)

    await ctx.db.patch(messageId, {
      human_labels,
      reviewed_by: userId,
      reviewed_at: Date.now(),
      low_confidence: false,
    })

    const newDoc = await ctx.db.get(messageId)
    if (newDoc) await onMessageUpdated(ctx, oldDoc, newDoc)
  },
})

export const discardMessage = mutation({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const oldDoc = await ctx.db.get(messageId)
    if (!oldDoc) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, oldDoc.game_id)

    await ctx.db.patch(messageId, {
      low_confidence: false,
      discarded: true,
    })

    // discarded=true → el mensaje sale de todos los aggregates activos
    await onMessageRemoved(ctx, oldDoc)
  },
})

export const markAsJunk = mutation({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const userId = await requireAuth(ctx)
    const oldDoc = await ctx.db.get(messageId)
    if (!oldDoc) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, oldDoc.game_id)

    await ctx.db.patch(messageId, {
      human_labels: ['Junk'],
      reviewed_by: userId,
      reviewed_at: Date.now(),
      low_confidence: false,
      discarded: true,
    })

    await onMessageRemoved(ctx, oldDoc)
  },
})

async function incrementGameStats(
  ctx: any,
  game_id: number,
  delta: {
    total?: number
    low_confidence?: number
    discord?: number
    steam?: number
    reddit?: number
    label_deltas?: Record<string, number>
  }
) {
  const existing = await ctx.db
    .query('game_stats')
    .withIndex('by_game', (q: any) => q.eq('game_id', game_id))
    .first()

  const labelCounts = JSON.parse(existing?.label_counts ?? '{}') as Record<string, number>
  if (delta.label_deltas) {
    for (const [l, n] of Object.entries(delta.label_deltas)) {
      labelCounts[l] = Math.max(0, (labelCounts[l] ?? 0) + n)
    }
  }

  const patch = {
    game_id,
    total:          (existing?.total ?? 0) + (delta.total ?? 0),
    low_confidence: Math.max(0, (existing?.low_confidence ?? 0) + (delta.low_confidence ?? 0)),
    discord:        (existing?.discord ?? 0) + (delta.discord ?? 0),
    steam:          (existing?.steam ?? 0) + (delta.steam ?? 0),
    reddit:         (existing?.reddit ?? 0) + (delta.reddit ?? 0),
    label_counts:   JSON.stringify(labelCounts),
    updated_at:     Date.now(),
  }

  if (existing) {
    await ctx.db.patch(existing._id, patch)
  } else {
    await ctx.db.insert('game_stats', patch)
  }
}

async function insertBatchLogic(ctx: any, items: any[]) {
  let count = 0
  const newChunks: any[] = []

  for (const item of items) {
    const game = await ctx.db
      .query('games')
      .withIndex('by_numeric_id', (q: any) => q.eq('numeric_id', item.game_id))
      .first()

    if (!game) {
      console.error(`Juego no encontrado para numeric_id: ${item.game_id}`)
      continue
    }

    const existing = await ctx.db.query('messages')
      .withIndex('by_source', (q: any) =>
        q.eq('source_type', item.source_type).eq('source_id', item.source_id),
      )
      .first()

    if (existing) continue

    const lowConfidence = item.message.low_confidence

    const messageId = await ctx.db.insert('messages', {
      ...item.message,
      source_type: item.source_type,
      source_id: item.source_id,
      game_id: item.game_id,
      timestamp: item.timestamp,
      low_confidence: lowConfidence,
      labels: Array.from(new Set(item.chunks.flatMap((c: any) => c.labels))),
    })

    // Mantener aggregates sincronizados
    const inserted = await ctx.db.get(messageId)
    if (inserted) await onMessageInserted(ctx, inserted)

    for (const chunk of item.chunks) {
      // Escribir chunk SIN duplicar embedding en el doc nuevo
      const { embedding, ...chunkWithoutEmbedding } = chunk
      const chunkId = await ctx.db.insert('chunks', {
        ...chunkWithoutEmbedding,
        // embedding intencionalmente omitido para chunks NUEVOS.
        // Los chunks viejos seguirán teniéndolo hasta el Despliegue C.
        message_id: messageId,
        game_id: item.game_id,
      })

      // Escribir embedding en la tabla dedicada
      await ctx.db.insert('chunk_vectors', {
        chunk_id: chunkId,
        message_id: messageId,
        game_id: item.game_id,
        labels: chunk.labels,
        embedding: chunk.embedding,
      })

      newChunks.push({
        ...chunk,  // mantenemos embedding aquí porque evaluateAlerts lo usa en memoria
        _id: chunkId,
        message_id: messageId,
        game_id: item.game_id,
      })
    }

    await incrementGameStats(ctx, item.game_id, {
      total:          1,
      low_confidence: lowConfidence ? 1 : 0,
      discord:        item.source_type === 'discord' ? 1 : 0,
      steam:          item.source_type === 'steam'   ? 1 : 0,
      reddit:         item.source_type === 'reddit'  ? 1 : 0,
      label_deltas: Object.fromEntries(
        [...new Set(item.chunks.flatMap((c: any) => c.labels ?? []))].map(l => [l as string, 1])
      ),
    })
    count++
  }
  return { count, newChunks }
}

export const insertBatchInternal = internalMutation({
  args: { 
    items: v.array(ingestItem)
  },
  handler: async (ctx, { items }) => {
    return await insertBatchLogic(ctx, items)
  },
})

export const ingestAndCheckAlertsInternal = internalMutation({
  args: { 
    items: v.array(ingestItem)
  },
  handler: async (ctx, { items }) => {
    const { count, newChunks } = await insertBatchLogic(ctx, items)
    
    if (count > 0) {
      const alertItems = newChunks.map((c: any) => ({
        game_id: c.game_id,
        labels: c.labels,
        embedding: c.embedding,
        text: c.chunk_text,
        message_id: c.message_id,
      }))
      await evaluateAlerts(ctx, alertItems)
    }
    
    return { count }
  },
})

export const fetchByIds = internalQuery({
  args: { ids: v.array(v.id('messages')) },
  handler: async (ctx, { ids }) => {
    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get(id)
      if (doc) results.push(doc)
    }
    return results
  },
})

export const lowConfidenceBadge = query({
  args: { game_id: v.number() },
  returns: v.number(),
  handler: async (ctx, { game_id }) => {
    await requireGameAccess(ctx, game_id)
    return await aggMsgsLowConf.count(ctx, { namespace: game_id })
  },
})
