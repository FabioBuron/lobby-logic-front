import { mutation } from './_generated/server'
import { v } from 'convex/values'

/**
 * Mutación para cargar datos de prueba desde la UI (Dashboard).
 */
export const seedMockData = mutation({
  args: { game_id: v.optional(v.number()) },
  handler: async (ctx, { game_id }) => {
    // Si no se pasa game_id, buscamos el primer juego del usuario
    let targetGameId = game_id
    if (!targetGameId) {
      const identity = await ctx.auth.getUserIdentity()
      if (!identity) throw new Error('No autenticado')
      
      const game = await ctx.db.query('games')
        .withIndex('by_owner', q => q.eq('owner_id', identity.subject))
        .first()

      if (!game) {
        const counter = await ctx.db.query('counters')
          .withIndex('by_name', q => q.eq('name', 'game_counter')).first()
        const numeric_id = (counter?.value ?? 0) + 1

        await ctx.db.insert('games', {
          name: 'Demo Game',
          slug: 'demo-game',
          owner_id: identity.subject,
          numeric_id,
          active: false,
          steam_enabled: false,
          steam_app_ids: [],
          reddit_enabled: false,
          reddit_subreddits: [],
          discord_enabled: false,
          scraper_start_hour: 9,
          created_at: Date.now(),
          updated_at: Date.now(),
        })

        if (counter) {
          await ctx.db.patch(counter._id, { value: numeric_id })
        } else {
          await ctx.db.insert('counters', { name: 'game_counter', value: numeric_id })
        }
        targetGameId = numeric_id
      } else {
        targetGameId = game.numeric_id
      }
      }

      const mockData = [
      {
        text: "The game crashes every time I open the inventory on my Steam Deck. Very annoying!",
        labels: ["Bug", "Performance"],
        source: "steam",
        message_data: {
          hours_played: 120,
          recommended: false,
        }
      },
      {
        text: "I love the new update! The combat feels much more fluid now. Keep it up.",
        labels: ["Appreciation"],
        source: "reddit",
        message_data: {
          reddit_type: "post",
          url: "https://reddit.com/r/game/comments/123",
        }
      },
      {
        text: "The fire sword is way too powerful compared to the frost axe. It needs a nerf.",
        labels: ["Balance", "Criticism"],
        source: "discord",
        message_data: {
          channel_name: "balance-feedback",
        }
      }
      ]

      let count = 0
      for (const [index, msgData] of mockData.entries()) {
      const messageId = await ctx.db.insert('messages', {
        ...msgData.message_data,
        game_id: targetGameId,
        text: msgData.text,
        source_type: msgData.source as "discord" | "steam" | "reddit",
        source_id: `seed_${Date.now()}_${index}`,
        timestamp: Date.now() / 1000,
        fetched_at: Date.now(),
        labels: msgData.labels,
        low_confidence: false,
        pipeline_phase: 6,
      })

      // Insertar chunks simulados
      await ctx.db.insert('chunks', {
        message_id: messageId,
        game_id: targetGameId,
        chunk_text: msgData.text,
        chunk_index: 0,
        embedding: new Array(768).fill(0.0),
        labels: msgData.labels,
        confidence_scores: Object.fromEntries(msgData.labels.map((l: string) => [l, 0.9])),
        cache_hit: false,
        embedding_method: 'late',
      })
      count++
    }
    return { success: true, count }
  },
})
