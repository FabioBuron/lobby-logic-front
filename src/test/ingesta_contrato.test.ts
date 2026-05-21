import { test, expect, describe } from 'vitest'

/**
 * Test de humo del contrato de ingesta.
 *
 * Importante: esto NO ejecuta el validador real de Convex. Solo valida
 * fixtures sanitizados que deben coincidir con el payload final enviado
 * a `messages.ingestAndCheckAlertsInternal`.
 *
 * Para cubrir propiedades extra rechazadas por `v.object`, hay que anadir
 * una prueba de integracion con Convex o exportar un helper de normalizacion
 * y testearlo antes de llamar a la mutation.
 */
const ingestItemValidator = {
  source_type: ["discord", "steam", "reddit"],
  message: {
    required: ["text", "fetched_at", "low_confidence", "pipeline_phase"],
    optional: [
      "context_json", "language", "channel_id", "channel_name", 
      "guild_id", "is_reply", "reply_to_id", "has_attachments",
      "app_id", "recommended", "hours_played", "score", "url", 
      "early_access", "parent_id", "reddit_type"
    ]
  },
  chunks: {
    required: ["chunk_text", "chunk_index", "labels", "confidence_scores", "cache_hit", "embedding", "embedding_method"]
  }
}

// Función auxiliar para validar contra nuestro contrato
function validateIngestItem(item: any) {
  // 1. Root fields
  if (!ingestItemValidator.source_type.includes(item.source_type)) return false
  if (typeof item.source_id !== 'string') return false
  if (typeof item.game_id !== 'number') return false
  if (typeof item.timestamp !== 'number') return false

  // 2. Message fields
  for (const field of ingestItemValidator.message.required) {
    if (item.message[field] === undefined) return false
  }

  // 3. Chunks
  if (!Array.isArray(item.chunks)) return false
  const allowedChunkFields = new Set(ingestItemValidator.chunks.required)
  for (const chunk of item.chunks) {
    for (const field of ingestItemValidator.chunks.required) {
      if (chunk[field] === undefined) return false
    }
    for (const field of Object.keys(chunk)) {
      if (!allowedChunkFields.has(field)) return false
    }
  }

  return true
}

describe('Validación de contrato de Ingesta (Auditoría Post-V6)', () => {

  const baseChunk = {
    chunk_text: "Test chunk",
    chunk_index: 0,
    labels: ["Bug"],
    confidence_scores: { Bug: 0.95 },
    cache_hit: false,
    embedding: new Array(768).fill(0.1),
    embedding_method: "late"
  }

  test('Discord: mensaje sin reply y sin channel_name', () => {
    const payload = {
      source_type: "discord",
      source_id: "123456789",
      game_id: 1,
      timestamp: 1621524000,
      message: {
        text: "Hola mundo",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        guild_id: "guild_123",
        has_attachments: false
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(true)
  })

  test('Discord: con reply y channel_name', () => {
    const payload = {
      source_type: "discord",
      source_id: "123456790",
      game_id: 1,
      timestamp: 1621524001,
      message: {
        text: "Respuesta",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        channel_id: "chan_456",
        channel_name: "general",
        is_reply: true,
        reply_to_id: "123456789"
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(true)
  })

  test('Steam: review completa con app_id, score, early_access', () => {
    const payload = {
      source_type: "steam",
      source_id: "steam_rev_1",
      game_id: 1,
      timestamp: 1621524002,
      message: {
        text: "Gran juego",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        app_id: 570,
        recommended: true,
        hours_played: 150,
        score: 42,
        early_access: false,
        url: "http://steam.com/rev/1"
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(true)
  })

  test('Reddit: post raíz (parent_id ausente)', () => {
    const payload = {
      source_type: "reddit",
      source_id: "post:abc123",
      game_id: 1,
      timestamp: 1621524003,
      message: {
        text: "Titulo del post",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        reddit_type: "post"
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(true)
  })

  test('Reddit: comment con parent_id', () => {
    const payload = {
      source_type: "reddit",
      source_id: "comment:def456",
      game_id: 1,
      timestamp: 1621524004,
      message: {
        text: "Comentario",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        reddit_type: "comment",
        parent_id: "post:abc123"
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(true)
  })

  test('Debería fallar si faltan campos obligatorios del pipeline (fetched_at)', () => {
    const payload = {
      source_type: "discord",
      source_id: "123",
      game_id: 1,
      timestamp: 123,
      message: {
        text: "Error",
        // fetched_at falta
        low_confidence: false,
        pipeline_phase: 6
      },
      chunks: [baseChunk]
    }
    expect(validateIngestItem(payload)).toBe(false)
  })

  test('Debe rechazar game_id dentro de chunks porque Convex v.object no acepta campos extra', () => {
    const payload = {
      source_type: "steam",
      source_id: "steam_rev_2",
      game_id: 1,
      timestamp: 1621524002,
      message: {
        text: "Gran juego",
        fetched_at: Date.now(),
        low_confidence: false,
        pipeline_phase: 6,
        app_id: 570,
      },
      chunks: [{ ...baseChunk, game_id: 1 }],
    }

    expect(validateIngestItem(payload)).toBe(false)
  })
})
