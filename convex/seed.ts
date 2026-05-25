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
          labels: ["Bug", "Performance", "Criticism"],
          source: "steam",
          message_data: {
            hours_played: 120,
            recommended: false,
          },
          chunks: [
            {
              text: "The game crashes every time I open the inventory on my Steam Deck.",
              labels: ["Bug", "Performance"]
            },
            {
              text: "Very annoying!",
              labels: ["Criticism"]
            }
          ]
        },
        {
          text: "I love the new update! The combat feels much more fluid now. Keep it up.",
          labels: ["Appreciation"],
          source: "reddit",
          message_data: {
            reddit_type: "post",
            url: "https://reddit.com/r/game/comments/123",
          },
          chunks: [
            {
              text: "I love the new update!",
              labels: ["Appreciation"]
            },
            {
              text: "The combat feels much more fluid now.",
              labels: ["Appreciation"]
            },
            {
              text: "Keep it up.",
              labels: ["Appreciation"]
            }
          ]
        },
        {
          text: "The fire sword is way too powerful compared to the frost axe. It needs a nerf.",
          labels: ["Balance", "Criticism", "Suggestion"],
          source: "discord",
          message_data: {
            channel_name: "balance-feedback",
          },
          chunks: [
            {
              text: "The fire sword is way too powerful compared to the frost axe.",
              labels: ["Balance", "Criticism"]
            },
            {
              text: "It needs a nerf.",
              labels: ["Suggestion"]
            }
          ]
        },
        {
          text: "I've been playing for 50 hours and the new multiplayer matchmaking is a disaster. It takes 10 minutes to find a match and then someone disconnects. Please revert the matchmaking changes or add an offline mode.",
          labels: ["Criticism", "Bug", "Performance", "Suggestion"],
          source: "steam",
          message_data: {
            hours_played: 50,
            recommended: false,
            url: "https://store.steampowered.com/app/570",
          },
          chunks: [
            {
              text: "I've been playing for 50 hours and the new multiplayer matchmaking is a disaster.",
              labels: ["Criticism"]
            },
            {
              text: "It takes 10 minutes to find a match and then someone disconnects.",
              labels: ["Bug", "Performance"]
            },
            {
              text: "Please revert the matchmaking changes or add an offline mode.",
              labels: ["Suggestion"]
            }
          ]
        },
        {
          text: "The UI design is absolutely beautiful, but the performance has tanked since patch 1.2. My FPS drops from 60 to 20 during boss fights. Are developers working on optimization? Otherwise, the game is still amazing.",
          labels: ["Appreciation", "Performance", "Criticism"],
          source: "reddit",
          message_data: {
            reddit_type: "comment",
            url: "https://reddit.com/r/game/comments/456",
          },
          chunks: [
            {
              text: "The UI design is absolutely beautiful, but the performance has tanked since patch 1.2.",
              labels: ["Appreciation", "Performance"]
            },
            {
              text: "My FPS drops from 60 to 20 during boss fights.",
              labels: ["Performance"]
            },
            {
              text: "Are developers working on optimization?",
              labels: ["Criticism"]
            },
            {
              text: "Otherwise, the game is still amazing.",
              labels: ["Appreciation"]
            }
          ]
        },
        {
          text: "Hey folks, just wanted to say the tank character is totally useless now after the latest armor adjustments. Can we get a small HP buff to balance things out? The shield skill has a nice cooldown now though.",
          labels: ["Balance", "Criticism", "Suggestion", "Appreciation"],
          source: "discord",
          message_data: {
            channel_name: "hero-balance",
          },
          chunks: [
            {
              text: "Hey folks, just wanted to say the tank character is totally useless now after the latest armor adjustments.",
              labels: ["Criticism", "Balance"]
            },
            {
              text: "Can we get a small HP buff to balance things out?",
              labels: ["Suggestion", "Balance"]
            },
            {
              text: "The shield skill has a nice cooldown now though.",
              labels: ["Appreciation", "Balance"]
            }
          ]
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
          low_confidence: index % 2 === 0, // Alternar para tener algunos en revisión
          pipeline_phase: 6,
        })

        // Insertar chunks simulados
        for (const [chunkIdx, chunkData] of msgData.chunks.entries()) {
          const VALID_LABELS = ["Bug", "Balance", "Criticism", "Suggestion", "Appreciation", "Performance", "Junk"]
          const confidenceScores: Record<string, number> = {}
          for (const label of chunkData.labels) {
            if (VALID_LABELS.includes(label)) {
              confidenceScores[label] = 0.9
            }
          }

          const chunkId = await ctx.db.insert('chunks', {
            message_id: messageId,
            game_id: targetGameId,
            chunk_text: chunkData.text,
            chunk_index: chunkIdx,
            labels: chunkData.labels,
            confidence_scores: confidenceScores,
            cache_hit: false,
            embedding_method: 'late',
          })

          await ctx.db.insert('chunk_vectors', {
            chunk_id: chunkId,
            message_id: messageId,
            game_id: targetGameId,
            labels: chunkData.labels,
            embedding: new Array(768).fill(0.0),
          })
        }
        count++
      }
      return { success: true, count }
  },
})
