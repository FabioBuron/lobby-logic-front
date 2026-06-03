import { mutation, query, internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'
import { paginationOptsValidator } from 'convex/server'
import { internal } from './_generated/api'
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
      Generic: v.optional(v.float64()),
    }),
    cache_hit: v.boolean(),
    embedding: v.array(v.float64()),
    embedding_method: v.union(v.literal("late"), v.literal("classic")),
    low_confidence: v.optional(v.boolean()),
    low_confidence_reason: v.optional(v.string()),
  })),
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

type AuthUserIds = {
  primary: string
  all: string[]
}

async function requireAuth(ctx: any): Promise<AuthUserIds> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error('No autenticado')
  }
  return {
    primary: identity.tokenIdentifier,
    all: Array.from(new Set([identity.tokenIdentifier, identity.subject])),
  }
}

function ownsGame(game: { owner_id: string } | null, userIds: AuthUserIds) {
  return !!game && userIds.all.includes(game.owner_id)
}

async function requireGameAccess(ctx: any, game_id: number) {
  const userIds = await requireAuth(ctx)
  const game = await ctx.db.query('games')
    .withIndex('by_numeric_id', (q: any) => q.eq('numeric_id', game_id))
    .first()
  if (!ownsGame(game, userIds)) throw new Error('Sin permisos')
  return game
}

export const fetchById = internalQuery({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id)
  },
})

export const getMessage = query({
  args: { messageId: v.string() },
  handler: async (ctx, { messageId }) => {
    let doc: any = null

    // 1. Intentar obtener por ID interno de Convex de forma segura
    const normalizedId = ctx.db.normalizeId("messages", messageId)
    if (normalizedId) {
      doc = await ctx.db.get(normalizedId)
    }

    // 2. Si no se encontró (o si era una string con el source_id), buscar por índice de origen
    if (!doc) {
      doc = await ctx.db
        .query('messages')
        .withIndex('by_source', (q: any) => q.eq('source_type', 'discord').eq('source_id', messageId))
        .first()
        
      if (!doc) {
        // Reintentar para steam/reddit si hiciera falta (búsqueda genérica por source_id)
        for (const type of ['steam', 'reddit'] as const) {
          doc = await ctx.db
            .query('messages')
            .withIndex('by_source', (q: any) => q.eq('source_type', type).eq('source_id', messageId))
            .first()
          if (doc) break
        }
      }
    }

    if (!doc) return null
    
    // Validar acceso de forma no destructiva para evitar crasheos fatales (Server Error)
    // durante el proceso de inicialización y sincronización de la sesión de Clerk con Convex.
    try {
      await requireGameAccess(ctx, doc.game_id)
    } catch {
      return null
    }
    
    const chunks = await ctx.db
      .query('chunks')
      .withIndex('by_message', (q: any) => q.eq('message_id', doc._id))
      .collect()
      
    return {
      ...projectMessage(doc),
      chunks,
    }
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
    context_json: msg.context_json,
    is_reply: msg.is_reply,
    reply_to_id: msg.reply_to_id,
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
    // OMITIDO: fetched_at, pipeline_phase, has_attachments, early_access,
    //          parent_id, reddit_type
  }
}
async function hydrateChunks(ctx: any, messageIds: any[]) {
  const result: Record<string, any[]> = {}
  const promises = messageIds.map(async (mid) => {
    const chunks = await ctx.db
      .query('chunks')
      .withIndex('by_message', (q: any) => q.eq('message_id', mid))
      .take(500)
    result[mid] = chunks
      .sort((a: any, b: any) => (a.chunk_index ?? 0) - (b.chunk_index ?? 0))
      .map((c: any) => ({
        _id: c._id,
        message_id: c.message_id,
        chunk_index: c.chunk_index,
        chunk_text: c.chunk_text,
        labels: c.labels,
        confidence_scores: c.confidence_scores,
        low_confidence: c.low_confidence,
        low_confidence_reason: c.low_confidence_reason,
      }))
  })
  await Promise.all(promises)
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
    const CAP = 100
    const results = await ctx.db
      .query('messages')
      .withIndex('by_low_confidence', (q) =>
        q.eq('low_confidence', true).eq('game_id', game_id),
      )
      .order('desc')
      .take(CAP + 1)

    const raw = results.map(projectMessage)
    const paged = raw.slice(0, CAP)

    // Pre-hidratar chunks igual que listMessages
    const messageIds = paged.map((m: any) => m._id)
    const chunksByMessage = await hydrateChunks(ctx, messageIds)
    const items = paged.map((m: any) => ({ ...m, chunks: chunksByMessage[m._id] ?? [] }))

    return { items, capped: raw.length > CAP }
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

/** Convex no puede importar de src/lib — mapa local sincronizado con labels.ts */
const HUMAN_LABEL_NORMALIZE: Record<string, string> = {
  Bug: 'Bug', Balance: 'Balance',
  Crítica: 'Criticism', Criticism: 'Criticism',
  Sugerencia: 'Suggestion', Suggestion: 'Suggestion',
  Aprecio: 'Appreciation', Appreciation: 'Appreciation',
  Rendimiento: 'Performance', Performance: 'Performance',
  Basura: 'Junk', Junk: 'Junk',
  Genérico: 'Generic', Generic: 'Generic',
}

async function clearChunksLowConfidence(ctx: any, messageId: any) {
  const chunks = await ctx.db
    .query('chunks')
    .withIndex('by_message', (q: any) => q.eq('message_id', messageId))
    .collect()
  const promises = chunks
    .filter((c: any) => c.low_confidence)
    .map((c: any) => {
      const { _id, _creationTime, low_confidence, low_confidence_reason, ...rest } = c
      return ctx.db.replace(c._id, {
        ...rest,
        low_confidence: false,
      })
    })
  await Promise.all(promises)
}

export const labelMessage = mutation({
  args: {
    messageId: v.id('messages'),
    human_labels: v.array(v.string()),
  },
  handler: async (ctx, { messageId, human_labels }) => {
    const { primary: userId } = await requireAuth(ctx)
    const oldDoc = await ctx.db.get(messageId)
    if (!oldDoc) throw new Error('Mensaje no encontrado')
    await requireGameAccess(ctx, oldDoc.game_id)

    // Normalizar a PascalCase EN antes de persistir
    const normalized_labels = human_labels
      .map(l => HUMAN_LABEL_NORMALIZE[l])
      .filter((l): l is string => Boolean(l))

    await ctx.db.patch(messageId, {
      human_labels: normalized_labels,
      reviewed_by: userId,
      reviewed_at: Date.now(),
      low_confidence: false,
    })
    await clearChunksLowConfidence(ctx, messageId)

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
    await clearChunksLowConfidence(ctx, messageId)

    // discarded=true → el mensaje sale de todos los aggregates activos
    await onMessageRemoved(ctx, oldDoc)
  },
})

export const markAsJunk = mutation({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    const { primary: userId } = await requireAuth(ctx)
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
    await clearChunksLowConfidence(ctx, messageId)

    await onMessageRemoved(ctx, oldDoc)
  },
})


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

    const lowConfidence =
      item.message.low_confidence ||
      item.chunks.some((c: any) => c.low_confidence === true)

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
        _id:        chunkId,
        message_id: messageId,
        game_id:    item.game_id,
        labels:     chunk.labels,
        chunk_text: chunk.chunk_text,
        embedding:  chunk.embedding,  // referencia, no copia — ya no hay spread del objeto entero
      })
    }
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
        game_id:    c.game_id,
        labels:     c.labels,
        embedding:  c.embedding,
        text:       c.chunk_text,
        message_id: String(c.message_id),
      }))
      await ctx.scheduler.runAfter(0, internal.alerts.evaluateAlertsJob, { items: alertItems })
    }

    // Update running mean for anisotropy mitigation (Juez A Warning - only process newly inserted chunks)
    const batchEmbeddingsByGame = new Map<number, number[][]>()
    for (const chunk of newChunks) {
      const gameId = chunk.game_id as number
      if (!chunk.embedding) continue
      const existing = batchEmbeddingsByGame.get(gameId) ?? []
      existing.push(chunk.embedding)
      batchEmbeddingsByGame.set(gameId, existing)
    }
    for (const [gameId, vectors] of batchEmbeddingsByGame) {
      await ctx.scheduler.runAfter(0, internal.embeddingStats.updateRunningMean, {
        game_id: gameId,
        batch_vectors: vectors,
      })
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

export const fetchMetadataByIds = query({
  args: { ids: v.array(v.id('messages')) },
  handler: async (ctx, { ids }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error('No autenticado')

    const results = []
    for (const id of ids) {
      const doc = await ctx.db.get(id)
      if (doc) {
        results.push({
          _id: doc._id,
          source_type: doc.source_type,
          channel_id: doc.channel_id,
          timestamp: doc.timestamp,
        })
      }
    }
    return results
  },
})
