import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({

  // ─────────────────────────────────────────────────────────────────────────
  // GAMES
  // Fuente de verdad de qué juegos están en el sistema.
  // El _id de Convex es el identificador para el frontend.
  // numeric_id es el entero que usan los scrapers (Pydantic valida int).
  // ─────────────────────────────────────────────────────────────────────────

  games: defineTable({
    name: v.string(),   // "Dota 2", "Elden Ring"
    slug: v.string(),   // "dota-2", "elden-ring" — URL-safe, único global
    numeric_id: v.number(),   // entero secuencial (1, 2, 3…) para los scrapers

    owner_id: v.string(),     // subject del JWT de Clerk — filtra por usuario

    active: v.boolean(),      // false = pausa todos los scrapers del juego

    steam_enabled: v.boolean(),
    steam_app_ids: v.optional(v.array(v.number())),
    // array: un juego puede tener varios app_ids (DLCs)
    // ej: [570] para Dota 2

    reddit_enabled: v.boolean(),
    reddit_subreddits: v.optional(v.array(v.string())),
    // sin prefijo r/ — ej: ["DotA2", "DotA2Trade"]

    discord_enabled: v.boolean(),
    discord_guild_id: v.optional(v.string()),
    // Los canales Discord se gestionan en monitored_channels del scraper,
    // no aquí. Este flag activa/desactiva el procesamiento de sus mensajes.

    scraper_start_hour: v.optional(v.number()),
    scraper_running: v.optional(v.boolean()),
    // Hora UTC (0–23) de la primera ejecución del scraper.
    // El scraper corre cada 8h a partir de esa hora:
    //   si start_hour = 9  → corre a las 09:00, 17:00, 01:00 UTC
    //   si start_hour = 0  → corre a las 00:00, 08:00, 16:00 UTC
    // Si es undefined el scraper usa su default interno (normalmente 00:00 UTC).

    last_viewed_at: v.optional(v.number()), // unix timestamp ms — última visita al feed

    created_at: v.number(),   // unix timestamp ms
    updated_at: v.number(),   // unix timestamp ms
  })
    .index('by_slug', ['slug'])
    .index('by_active', ['active'])
    .index('by_numeric_id', ['numeric_id'])  // lookup desde pipeline y scrapers
    .index('by_owner', ['owner_id'])   // listar juegos de un usuario
    .index('by_discord_guild_id', ['discord_guild_id']),   // listar juegos de un usuario


  // ─────────────────────────────────────────────────────────────────────────
  // MESSAGES
  // Mensajes originales de los scrapers + metadatos del pipeline.
  // Cada mensaje puede tener N chunks (tabla chunks).
  // ─────────────────────────────────────────────────────────────────────────

  messages: defineTable({
    // ── Identidad ─────────────────────────────────────────────
    source_type: v.union(
      v.literal('discord'),
      v.literal('steam'),
      v.literal('reddit')
    ),
    source_id: v.string(),
    // message_id (Discord) | recommendationid (Steam) 
    // Reddit: "post:{id}" o "comment:{id}" para evitar colisiones de namespace (Audit D7)
    game_id: v.number(),      // numeric_id del juego (no el _id de Convex)

    // ── Contenido ─────────────────────────────────────────────
    text: v.string(),            // texto original, sin el contexto concatenado
    context_json: v.optional(v.string()), // array context del scraper como JSON string
    language: v.optional(v.string()),

    // ── Metadatos Discord ──────────────────────────────────────
    channel_id: v.optional(v.string()),
    guild_id: v.optional(v.string()),
    is_reply: v.optional(v.boolean()),
    reply_to_id: v.optional(v.string()),
    has_attachments: v.optional(v.boolean()),
    channel_name: v.optional(v.string()),
    // Solo presente si use_name_as_context=true en monitored_channels.
    // El pipeline lo usa como prefijo [#nombre] en Fase 2 al embedar.
    // El campo text se preserva limpio — el prefijo no se almacena en Convex.

    // ── Metadatos Steam ────────────────────────────────────────
    app_id: v.optional(v.number()),
    recommended: v.optional(v.boolean()),  // true = review positiva
    hours_played: v.optional(v.number()),
    score: v.optional(v.number()),   // votos positivos en Steam
    url: v.optional(v.string()),
    early_access: v.optional(v.boolean()),

    // ── Metadatos Reddit ───────────────────────────────────────
    parent_id: v.optional(v.string()),
    reddit_type: v.optional(v.string()),  // "post" | "comment"

    // ── Timestamps ────────────────────────────────────────────
    timestamp: v.number(),  // timestamp original de la plataforma (unix s)
    fetched_at: v.number(),  // cuando el scraper lo procesó (unix ms)

    // ── Estado del pipeline ───────────────────────────────────
    low_confidence: v.boolean(),
    // true → entra en cola de revisión humana
    // se activa cuando ninguna etiqueta supera el umbral de confianza

    pipeline_phase: v.number(),
    labels: v.optional(v.array(v.string())),

    discarded: v.optional(v.boolean()),
    // fase donde terminó el procesamiento (6 = completado, <6 = fallo parcial)

    // ── Revisión humana (Feature 2) ──────────────────────────
    human_labels: v.optional(v.array(v.string())),
    reviewed_by:  v.optional(v.string()),
    reviewed_at:  v.optional(v.number()),
  })
    .index('by_game', ['game_id'])
    .index('by_source', ['source_type', 'source_id'])
    // by_source: deduplicación — verificar si ya existe (source_type, source_id)
    .index('by_low_confidence', ['low_confidence', 'game_id'])
    // by_low_confidence: cola de revisión humana filtrada por juego
    .index('by_game_source', ['game_id', 'source_type'])
    .index('by_game_timestamp', ['game_id', 'timestamp']),

  // ─────────────────────────────────────────────────────────────────────────
  // CHUNKS
  // Oraciones generadas por Late Chunking, con embeddings y clasificación.
  // Relación 1:N con messages — un mensaje tiene N chunks.
  // game_id está denormalizado para poder filtrar en vectorIndex.
  // ─────────────────────────────────────────────────────────────────────────

  chunks: defineTable({
    // ── Relación con messages ──────────────────────────────────
    message_id: v.id('messages'),  // FK → messages._id
    chunk_index: v.number(),        // posición 0-based dentro del mensaje
    chunk_text: v.string(),        // texto de la oración/chunk


    // ── Clasificación mmBERT ───────────────────────────────────
    labels: v.array(v.string()),
    // etiquetas activas (prob > 0.5): ["Bug", "Performance"]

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

    // ── Metadatos del pipeline ─────────────────────────────────
    cache_hit: v.boolean(),
    // true = etiquetas copiadas de Qdrant (cache hit), no de mmBERT

    embedding_method: v.union(
      v.literal('late'),     // Late Chunking (producción)
      v.literal('classic')   // chunking clásico (legacy/fallback)
    ),

    game_id: v.number(),
    // denormalizado desde messages.game_id
    // necesario para filtrar en vectorIndex (Convex solo filtra por campos propios)

    // Pipeline-computed confidence flag (single source of truth from VPS label_core)
    low_confidence: v.optional(v.boolean()),
    low_confidence_reason: v.optional(v.string()),

    // Legacy embedding field for backward compatibility during migration Despliegue C
    embedding: v.optional(v.array(v.float64())),
  })
    .index('by_message', ['message_id'])
    .index('by_game_label', ['game_id', 'labels'])
    .index('by_chunk_low_confidence', ['low_confidence', 'game_id']),

  // Nueva tabla dedicada solo a búsqueda vectorial.
  // Tiene su propio vectorIndex con los mismos filtros.
  chunk_vectors: defineTable({
    chunk_id: v.id('chunks'),
    message_id: v.id('messages'),  // desnormalizado para evitar leer chunks tras vectorSearch
    game_id: v.number(),
    labels: v.array(v.string()),
    embedding: v.array(v.float64()),
  })
    .vectorIndex('by_embedding', {
      vectorField: 'embedding',
      dimensions: 768,
      filterFields: ['game_id', 'labels'],
    })
    .index('by_chunk', ['chunk_id'])
    .index('by_message', ['message_id'])
    .index('by_game', ['game_id']),


  // ─────────────────────────────────────────────────────────────────────────
  // ALERTS
  // Alertas configuradas por el usuario por juego.
  // Dos tipos: semántica (frase similar) y volumen (umbral de etiqueta/hora).
  // ─────────────────────────────────────────────────────────────────────────

  alerts: defineTable({
    owner_id: v.string(),   // subject JWT de Clerk — nunca listar alertas de otros
    game_id: v.number(),   // numeric_id del juego

    name: v.string(),     // nombre visible: "Crashes al inicio"
    type: v.union(
      v.literal('semantic'),  // alerta por similitud semántica con una frase
      v.literal('volume')     // alerta cuando una etiqueta supera un umbral/hora
    ),
    active: v.boolean(),    // toggle del usuario — si false no se evalúa
    last_fired_at: v.optional(v.number()), // Timestamp de la última vez que esta alerta disparó una notificación.
    // ── Campos semántica (solo si type === 'semantic') ─────────
    phrase: v.optional(v.string()),   // frase vigilada
    embedding: v.optional(v.array(v.float64())),
    // vector precalculado de la phrase — se calcula al crear la alerta
    // el motor de búsqueda compara chunks nuevos contra este vector
    similarity_threshold: v.optional(v.number()),
    // umbral mínimo de similitud coseno para disparar (0.0–1.0, default 0.82)

    // ── Campos volumen (solo si type === 'volume') ─────────────
    label: v.optional(v.string()),  // etiqueta vigilada: "Bug"
    volume_threshold: v.optional(v.number()),  // mensajes/hora para disparar
  })
    .index('by_game', ['game_id'])
    .index('by_game_active', ['game_id', 'active'])
    .index('by_owner', ['owner_id']),

  counters: defineTable({
    name: v.string(),   // "game_numeric_id"
    value: v.number(),
  }).index('by_name', ['name']),

  rate_limits: defineTable({
    key: v.string(),
    count: v.number(),
    reset_at: v.number(),
  }).index('by_key', ['key']),

  // ─────────────────────────────────────────────────────────────────────────
  // NOTIFICATIONS
  // Notificaciones generadas cuando una alerta se dispara.
  // Se muestran en la campana del dashboard en tiempo real.
  // ─────────────────────────────────────────────────────────────────────────

  notifications: defineTable({
    owner_id: v.string(),   // subject JWT de Clerk

    game_id: v.number(), // numeric_id del juego
    alert_id: v.id('alerts'), // _id de la alerta que la generó
    alert_name: v.string(), // nombre de la alerta (desnormalizado para display)
    alert_type: v.union(
      v.literal('semantic'),
      v.literal('volume')
    ),

    read: v.boolean(),      // false = sin leer (muestra badge en la campana)

    // ── Payload semántica (solo si alert_type === 'semantic') ──
    message_id: v.optional(v.id('messages')),
    // _id del mensaje que disparó la alerta
    matched_chunk: v.optional(v.string()),
    // texto del chunk que superó el threshold
    match_score: v.optional(v.number()),
    // similitud coseno del match (0.0–1.0)

    // ── Payload volumen (solo si alert_type === 'volume') ──────
    volume_count: v.optional(v.number()),
    // número de mensajes de esa etiqueta en la última hora
    volume_label: v.optional(v.string()),
    // etiqueta que superó el umbral: "Bug"
  })
    .index('by_owner', ['owner_id'])
    .index('by_owner_read', ['owner_id', 'read'])
    .index('by_game', ['game_id'])
    .index('by_owner_game', ['owner_id', 'game_id']),

  // ─── GAME_STATS ───────────────────────────────────────────────────────────────
  // Contador desnormalizado por juego. Actualizado en cada inserción.

  game_stats: defineTable({
    game_id:        v.number(),
    total:          v.number(),
    low_confidence: v.number(),
    discord:        v.number(),
    steam:          v.number(),
    reddit:         v.number(),
    label_counts:   v.string(),   // JSON: Record<string, number>
    updated_at:     v.number(),
  }).index('by_game', ['game_id']),

  // ─── EMBEDDING_STATS ──────────────────────────────────────────────────────────
  // Running mean vector per game for anisotropy mitigation (mean centering).
  // Updated incrementally after each ingestion batch.

  embedding_stats: defineTable({
    game_id: v.number(),
    mean_vector: v.array(v.float64()),  // 768-dim running mean
    count: v.number(),                   // total vectors used to compute mean
    updated_at: v.number(),
  }).index('by_game', ['game_id']),

})
