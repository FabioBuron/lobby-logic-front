import { mutation, query, internalMutation } from './_generated/server'
import { v } from 'convex/values'
import { internal } from './_generated/api'


type Alert = {
  _id: any;
  type: 'volume' | 'semantic';
  label?: string;
  embedding?: number[];
  volume_threshold?: number;
  similarity_threshold?: number;
  name: string;
  game_id: number;
  owner_id: string;
  last_fired_at?: number;
};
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

function ownsRecord(record: { owner_id: string } | null, userIds: AuthUserIds) {
  return !!record && userIds.all.includes(record.owner_id)
}

async function requireGameAccess(ctx: any, game_id: number) {
  const userIds = await requireAuth(ctx)
  const game = await ctx.db.query('games')
    .withIndex('by_numeric_id', (q: any) => q.eq('numeric_id', game_id))
    .first()
  if (!ownsGame(game, userIds)) throw new Error('Sin permisos')
  return game
}

async function triggerNotification(ctx: any, alert: any, details: any) {
  const now = Date.now()
  
  // Re-leer para evitar race condition (M7)
  const freshAlert = await ctx.db.get(alert._id)
  if (!freshAlert || (now - (freshAlert.last_fired_at || 0) < 3600000)) {
    return
  }

  await ctx.db.patch(alert._id, { last_fired_at: now })

  await ctx.db.insert('notifications', {
    owner_id: alert.owner_id,
    game_id: alert.game_id,
    alert_id: alert._id,
    alert_name: alert.name,
    alert_type: alert.type,
    read: false,
    ...details,
  })
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export const unreadCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return 0
    const ownerIds = Array.from(new Set([identity.tokenIdentifier, identity.subject]))
    
    // Audit M4: Badge "99+"
    const unreadBatches = await Promise.all(ownerIds.map((ownerId) =>
      ctx.db.query('notifications')
        .withIndex('by_owner_read', q => q.eq('owner_id', ownerId).eq('read', false))
        .take(100),
    ))
    
    return new Set(unreadBatches.flat().map((n) => n._id)).size
  },
})

export const listAlerts = query({
  args: { game_id: v.number() },
  handler: async (ctx, { game_id }) => {
    await requireGameAccess(ctx, game_id)

    return await ctx.db
      .query('alerts')
      .withIndex('by_game', (q) => q.eq('game_id', game_id))
      .take(100)
  },
})

export const listNotifications = query({
  args: { 
    game_id: v.optional(v.number()),
    limit: v.optional(v.number()) 
  },
  returns: v.array(v.any()), // v.any() por simplicidad en este bloque de fixes, pero podrías ser más estricto
  handler: async (ctx, { game_id, limit }) => {
    const userIds = await requireAuth(ctx)

    const q = game_id !== undefined
      ? ctx.db.query('notifications').withIndex('by_owner_game', (q: any) => q.eq('owner_id', userIds.primary).eq('game_id', game_id))
      : ctx.db.query('notifications').withIndex('by_owner', (q: any) => q.eq('owner_id', userIds.primary))

    const safeLimit = Math.min(Math.max(limit ?? 20, 1), 100)
    const results = await q
      .order('desc')
      .take(safeLimit)

    if (results.length > 0 || userIds.all.length === 1) return results

    const legacyQ = game_id !== undefined
      ? ctx.db.query('notifications').withIndex('by_owner_game', (q: any) => q.eq('owner_id', userIds.all[1]).eq('game_id', game_id))
      : ctx.db.query('notifications').withIndex('by_owner', (q: any) => q.eq('owner_id', userIds.all[1]))

    return await legacyQ.order('desc').take(safeLimit)
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const createAlert = mutation({
  args: {
    name: v.string(),
    type: v.union(v.literal("semantic"), v.literal("volume")),
    game_id: v.number(),
    phrase: v.optional(v.string()),
    embedding: v.optional(v.array(v.float64())),
    similarity_threshold: v.optional(v.number()),
    label: v.optional(v.string()),
    volume_threshold: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { primary: owner_id } = await requireAuth(ctx)
    await requireGameAccess(ctx, args.game_id)

    return await ctx.db.insert('alerts', {
      ...args,
      owner_id,
      active: true,
      last_fired_at: 0,
    })
  },
})

export const setAlertActive = mutation({
  args: { alertId: v.id('alerts'), active: v.boolean() },
  handler: async (ctx, { alertId, active }) => {
    const userIds = await requireAuth(ctx)
    const alert = await ctx.db.get(alertId)
    if (!ownsRecord(alert, userIds)) throw new Error('Sin permisos')
    
    await ctx.db.patch(alertId, { active })
  },
})

export const deleteAlert = mutation({
  args: { alertId: v.id('alerts') },
  handler: async (ctx, { alertId }) => {
    const userIds = await requireAuth(ctx)
    const alert = await ctx.db.get(alertId)
    if (!ownsRecord(alert, userIds)) throw new Error('Sin permisos')

    await ctx.db.delete(alertId)
  },
})

export const markAsRead = mutation({
  args: { notificationIds: v.array(v.id('notifications')) },
  handler: async (ctx, { notificationIds }) => {
    const userIds = await requireAuth(ctx)
    
    for (const id of notificationIds) {
      const n = await ctx.db.get(id)
      if (ownsRecord(n, userIds)) {
        await ctx.db.patch(id, { read: true })
      }
    }
  },
})

export const markAllAsRead = mutation({
  args: { game_id: v.optional(v.number()) },
  handler: async (ctx, { game_id }) => {
    const { primary: userId } = await requireAuth(ctx)

    if (game_id !== undefined) {
      const all = await ctx.db
        .query('notifications')
        .withIndex('by_owner_game', q => q.eq('owner_id', userId).eq('game_id', game_id))
        .take(1000)
      for (const n of all) {
        if (!n.read) await ctx.db.patch(n._id, { read: true })
      }
    } else {
      const unread = await ctx.db
        .query('notifications')
        .withIndex('by_owner_read', q => q.eq('owner_id', userId).eq('read', false))
        .take(1000)
      for (const n of unread) await ctx.db.patch(n._id, { read: true })
    }
  },
})

export const evaluateAlertsJob = internalMutation({
  args: {
    items: v.array(v.object({
      game_id:    v.number(),
      labels:     v.array(v.string()),
      embedding:  v.optional(v.array(v.float64())),
      text:       v.string(),
      message_id: v.string(),
    })),
  },
  handler: async (ctx, { items }) => {
    await evaluateAlerts(ctx, items)
  },
})

// ─── Lógica de Procesamiento de Alertas ──────────────────────────────────────

export async function evaluateAlerts(ctx: any, items: any[]) {
  if (items.length === 0) return

  // Agrupar items por juego para optimizar queries
  const gameIds = Array.from(new Set(items.map((i: any) => i.game_id)))

  for (const gameId of gameIds) {
    const activeAlerts = await ctx.db
      .query('alerts')
      .withIndex('by_game_active', (q: any) => q.eq('game_id', gameId).eq('active', true))
      .take(500)

    const gameItems = items.filter((i: any) => i.game_id === gameId)

    // Fetch mean vector for this game for anisotropy mitigation (mean centering)
    const meanVectorDoc = await ctx.db
      .query('embedding_stats')
      .withIndex('by_game', (q: any) => q.eq('game_id', gameId))
      .first()
    const meanVector = meanVectorDoc?.mean_vector ?? null

    // 1. Alertas de Volumen (Audit R4: una sola query por juego)
    const NOW = Date.now()
    // Filtrar alertas que NO han disparado en la última hora (cooldown de 1h)
    const volumeAlerts = activeAlerts.filter((a: Alert) => {
      if (a.type !== 'volume' || !a.label) return false
      const cooledDown = NOW - (a.last_fired_at ?? 0) >= 3600000
      return cooledDown
    })

    if (volumeAlerts.length > 0) {
      const hourAgo = NOW / 1000 - 3600

      // Tomamos hasta 500 mensajes de la última hora (techo seguro para optimizar read budget)
      const recent = await ctx.db
        .query('messages')
        .withIndex('by_game_timestamp', (q: any) =>
          q.eq('game_id', gameId).gt('timestamp', hourAgo),
        )
        .take(500)

      const countsByLabel = new Map<string, number>()
      for (const m of recent as any[]) {
        const labels: string[] = m.human_labels ?? m.labels ?? []
        for (const l of labels) {
          countsByLabel.set(l, (countsByLabel.get(l) ?? 0) + 1)
        }
      }

      for (const alert of volumeAlerts) {
        const count = countsByLabel.get(alert.label!) ?? 0
        if (count >= (alert.volume_threshold ?? 10)) {
          await triggerNotification(ctx, alert, {
            volume_count: count,
            volume_label: alert.label,
          })
        }
      }
    }

    // 2. Alertas Semánticas
    const semanticAlerts = activeAlerts.filter((a: Alert) => a.type === 'semantic' && a.embedding)
    for (const alert of semanticAlerts) {
      const bestByMsg = new Map<string, { sim: number; item: any }>()
      for (const item of gameItems) {
        if (!item.embedding) continue
        const sim = centeredCosineSimilarity(alert.embedding!, item.embedding, meanVector)
        if (sim >= (alert.similarity_threshold ?? 0.35)) {
          const prev = bestByMsg.get(item.message_id)
          if (!prev || sim > prev.sim) bestByMsg.set(item.message_id, { sim, item })
        }
      }
      for (const { sim, item } of bestByMsg.values()) {
        await triggerNotification(ctx, alert, {
          message_id: item.message_id,
          match_score: sim,
          matched_chunk: item.text,
        })
      }
    }
  }
}

/**
 * La evaluacion de alertas de ingesta se ejecuta desde
 * `messages.ingestAndCheckAlertsInternal`, dentro de la misma mutation
 * que inserta los mensajes. No mantener una segunda entrada con v.any().
 */

// ─── Utilidades Matemáticas ───────────────────────────────────────────────────

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  let dotProduct = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i]
    normA += vecA[i] * vecA[i]
    normB += vecB[i] * vecB[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom === 0 ? 0 : dotProduct / denom
}

function centeredCosineSimilarity(vecA: number[], vecB: number[], mean: number[] | null): number {
  if (!mean) return cosineSimilarity(vecA, vecB)
  const a = vecA.map((v, i) => v - mean[i])
  const b = vecB.map((v, i) => v - mean[i])
  return cosineSimilarity(a, b)
}
