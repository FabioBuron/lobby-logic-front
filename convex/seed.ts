import { mutation, internalMutation } from './_generated/server'
import { v } from 'convex/values'
import { LABEL_TO_DB } from '../src/lib/labels'

/**
 * Mutación interna para cargar datos de prueba desde la CLI.
 */
export const seedMockData = internalMutation({
  args: { game_id: v.number() },
  handler: async (ctx, { game_id }) => {
    const mockData = [
      {
        text: "The game crashes every time I open the inventory on my Steam Deck. Very annoying!",
        labels: ["Bug", "Performance"],
        source: "steam",
        message_data: {
          author: "Gamer123",
          hours_played: 120,
          recommended: false,
        }
      },
      {
        text: "I love the new update! The combat feels much more fluid now. Keep it up.",
        labels: ["Appreciation"],
        source: "reddit",
        message_data: {
          author: "u/cool_player",
          reddit_type: "post",
          url: "https://reddit.com/r/game/comments/123",
        }
      },
      {
        text: "The fire sword is way too powerful compared to the frost axe. It needs a nerf.",
        labels: ["Balance", "Criticism"],
        source: "discord",
        message_data: {
          author: "Warrior99",
          channel_name: "balance-feedback",
        }
      }
    ]

    let count = 0
    for (const msgData of mockData) {
      const messageId = await ctx.db.insert('messages', {
        ...msgData.message_data,
        game_id: game_id,
        text: msgData.text,
        source_type: msgData.source,
        source_id: `seed_${Math.random()}`,
        timestamp: Date.now() / 1000,
        labels: msgData.labels,
        low_confidence: false,
      })

      // Insertar chunks simulados
      await ctx.db.insert('chunks', {
        message_id: messageId,
        game_id,
        chunk_text: msgData.text,
        chunk_index: 0,
        embedding: new Array(768).fill(0).map(() => Math.random()),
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
