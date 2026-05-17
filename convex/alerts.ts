import { mutation, query, action, internalMutation } from './_generated/server'
import { v } from 'convex/values'
import { api, internal } from './_generated/api'
import { Id } from './_generated/dataModel'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function triggerNotification(ctx: any, alert: any, details: any) {
  const now = Date.now()
  // Evitar spam: solo una notificación por alerta cada hora
  if (now - (alert.last_fired_at || 0) < 3600000) {
    return
  }

  await ctx.db.insert('notifications', {
    owner_id: alert.owner_id,
    game_id: alert.game_id,
    alert_id: alert._id,
    alert_name: alert.name,
    alert_type: alert.type,
    timestamp: now,
    read: false,
    ...details,
  })

  await ctx.db.patch(alert._id, { last_fired_at: now })
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export const listAlerts = query({
  args: { game_id: v.number() },
  handler: async (ctx, { game_id }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []

    return await ctx.db
      .query('alerts')
      .withIndex('by_game', (q) => q.eq('game_id', game_id))
      .collect()
  },
})

export const listNotifications = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []

    return await ctx.db
      .query('notifications')
      .withIndex('by_owner', (q) => q.eq('owner_id', identity.subject))
      .order('desc')
      .take(limit ?? 20)
  },
})

// ─── Mutations ────────────────────────────────────────────────────────────────

export const createAlert = mutation({
  args: {
    name: v.string(),
    type: v.union(v.literal("semantic"), v.literal("volume")),
    owner_id: v.string(),
    game_id: v.number(),
    phrase: v.optional(v.string()),
    embedding: v.optional(v.array(v.float64())),
    similarity_threshold: v.optional(v.number()),
    label: v.optional(v.string()),
    volume_threshold: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert('alerts', {
      ...args,
      active: true,
      last_fired_at: 0,
    })
  },
})

export const toggleAlert = mutation({
  args: { id: v.id('alerts'), active: v.boolean() },
  handler: async (ctx, { id, active }) => {
    await ctx.db.patch(id, { active })
  },
})

export const deleteAlert = mutation({
  args: { id: v.id('alerts') },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id)
  },
})

export const markAllAsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return

    const unread = await ctx.db
      .query('notifications')
      .withIndex('by_owner_read', (q) => q.eq('owner_id', identity.subject).eq('read', false))
      .collect()

    for (const n of unread) {
      await ctx.db.patch(n._id, { read: true })
    }
  },
})

// ─── Lógica de Procesamiento de Alertas ──────────────────────────────────────

/**
 * Función interna llamada tras la ingesta de mensajes.
 * Evalúa las alertas activas contra los nuevos chunks.
 */
export const checkAlertsInternal = internalMutation({
  args: { items: v.array(v.any()) },
  handler: async (ctx, { items }) => {
    if (items.length === 0) return

    // Agrupar items por juego para optimizar queries
    const gameIds = Array.from(new Set(items.map((i: any) => i.game_id)))

    for (const gameId of gameIds) {
      const activeAlerts = await ctx.db
        .query('alerts')
        .withIndex('by_game', (q) => q.eq('game_id', gameId))
        .filter((q) => q.eq(q.field('active'), true))
        .collect()

      const gameItems = items.filter((i: any) => i.game_id === gameId)

      for (const alert of activeAlerts) {
        if (alert.type === 'volume' && alert.label) {
          // 1. Alerta de Volumen
          const hourAgo = Date.now() / 1000 - 3600
          const recentCount = (await ctx.db
            .query('messages')
            .withIndex('by_game_timestamp', (q) => q.eq('game_id', gameId).gt('timestamp', hourAgo))
            .collect()
          ).filter((m: any) => Array.isArray(m.labels) && m.labels.includes(alert.label))
          if (recentCount.length >= (alert.volume_threshold ?? 10)) {
            await triggerNotification(ctx, alert, {
              volume_count: recentCount.length,
              volume_label: alert.label,
            })
          }
        } else if (alert.type === 'semantic' && alert.embedding) {
          // 2. Alerta Semántica
          // Buscamos si alguno de los nuevos chunks tiene alta similitud
          for (const item of gameItems) {
            if (!item.embedding) continue
            
            const sim = cosineSimilarity(alert.embedding, item.embedding)
            if (sim >= (alert.similarity_threshold ?? 0.85)) {
              await triggerNotification(ctx, alert, {
                message_id: item.message_id,
                match_score: sim,
                match_text: item.text,
              })
              break // Una notificación por batch es suficiente
            }
          }
        }
      }
    }
  },
})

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
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))
}
