import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { internal } from './_generated/api'


const SCORE_KEYS: Record<string, string> = {
  appreciation: 'Appreciation',
  balance:      'Balance',
  bug:          'Bug',
  criticism:    'Criticism',
  junk:         'Junk',
  performance:  'Performance',
  suggestion:   'Suggestion',
  Appreciation: 'Appreciation',
  Balance:      'Balance',
  Bug:          'Bug',
  Criticism:    'Criticism',
  Junk:         'Junk',
  Performance:  'Performance',
  Suggestion:   'Suggestion',
  generic: 'Generic',
  Generic: 'Generic',
}

function normalizeConfidenceScores(scores: Record<string, number>) {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(scores)) {
    const canonical = SCORE_KEYS[k]
    if (canonical && v !== null && v !== undefined) out[canonical] = v
  }
  return out
}

function normalizeItems(items: any[]): any[] {
  return items.map(item => {
    if (!item || typeof item !== 'object') return item
    const msg = item.message
    const normalizedMessage: any = msg ? {
      text: msg.text,
      context_json: msg.context_json ?? undefined,
      language: msg.language ?? undefined,
      fetched_at: msg.fetched_at,
      low_confidence: msg.low_confidence ?? false,
      pipeline_phase: msg.pipeline_phase,
      channel_id: msg.channel_id ?? undefined,
      channel_name: msg.channel_name ?? undefined,
      guild_id: msg.guild_id ?? undefined,
      is_reply: msg.is_reply ?? undefined,
      reply_to_id: msg.reply_to_id ?? undefined,
      has_attachments: msg.has_attachments ?? undefined,
      app_id: msg.app_id ?? undefined,
      recommended: msg.recommended ?? undefined,
      hours_played: msg.hours_played ?? undefined,
      score: msg.score ?? undefined,
      url: msg.url ?? undefined,
      early_access: msg.early_access ?? undefined,
      parent_id: msg.parent_id ?? undefined,
      reddit_type: msg.reddit_type ?? undefined,
    } : undefined

    return {
      source_type: item.source_type,
      source_id: item.source_id,
      game_id: item.game_id,
      timestamp: item.timestamp,
      message: normalizedMessage,
      chunks: Array.isArray(item.chunks)
        ? item.chunks.map((chunk: any) => {
            if (!chunk || typeof chunk !== 'object') return chunk
            const normalized: any = {
              chunk_text:       chunk.chunk_text,
              chunk_index:      chunk.chunk_index,
              cache_hit:        chunk.cache_hit,
              embedding_method: chunk.embedding_method,
              embedding:        chunk.embedding,
              labels: Array.isArray(chunk.labels)
                ? chunk.labels.map((l: string) => SCORE_KEYS[l] ?? l)
                : chunk.labels,
              confidence_scores: chunk.confidence_scores
                ? normalizeConfidenceScores(chunk.confidence_scores)
                : {},
              low_confidence:   chunk.low_confidence ?? undefined,
              low_confidence_reason: chunk.low_confidence_reason ?? undefined,
            }
            return normalized
          })
        : item.chunks,
    }
  })
}

const http = httpRouter()

export const ingestBatch = httpAction(async (ctx, request) => {
  // 1. Auth (Audit N5: Separar secretos)
  const secret = process.env.CONVEX_INGEST_API_KEY ?? process.env.INGEST_API_KEY
  if (!secret) return new Response('Ingest secret not configured', { status: 500 })

  const apiKey = request.headers.get('x-api-key')
  if (!apiKey || apiKey !== secret) {
    return new Response('Unauthorized', { status: 401 })
  }

  // 2. Parse y validación de body
  let body: any
  try {
    body = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  
  if (!Array.isArray(body?.messages)) {
    return new Response('Missing or invalid "messages" array', { status: 400 })
  }
  const msgItems = normalizeItems(body.messages)

  // 3. Lógica atómica (Audit B4: Evitar pérdida de alertas en reintentos)
  const result = await ctx.runMutation(internal.messages.ingestAndCheckAlertsInternal, { items: msgItems })

  return Response.json({ success: true, count: result.count })
})

http.route({
  path: '/ingest',
  method: 'POST',
  handler: ingestBatch,
})

export const getEmbeddingsForGame = httpAction(async (ctx, request) => {
  const secret = process.env.CONVEX_INGEST_API_KEY ?? process.env.INGEST_API_KEY
  const apiKey = request.headers.get('x-api-key')
  if (!secret || apiKey !== secret) return new Response('Unauthorized', { status: 401 })

  const url = new URL(request.url)
  const game_id = parseInt(url.searchParams.get('game_id') ?? '')
  const label = url.searchParams.get('label') ?? undefined  // filtro opcional
  
  let limit = parseInt(url.searchParams.get('limit') ?? '800')
  if (isNaN(limit) || limit <= 0) {
    limit = 800
  }
  // Acotar el límite máximo a 1000 para garantizar que el JSON de embeddings nunca exceda los 8MB
  if (limit > 1000) {
    limit = 1000
  }

  if (isNaN(game_id)) return new Response('game_id inválido', { status: 400 })

  const chunks = await ctx.runQuery(internal.clustering.getChunkEmbeddings, {
    game_id,
    label_filter: label,
    limit,
  })

  return Response.json({ chunks })
})

export const setScraperStatus = httpAction(async (ctx, request) => {
  const secret = process.env.CONVEX_INGEST_API_KEY ?? process.env.INGEST_API_KEY
  const apiKey = request.headers.get('x-api-key')
  if (!secret || apiKey !== secret) return new Response('Unauthorized', { status: 401 })

  let body: any
  try {
    body = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const { game_id, running } = body
  if (typeof game_id !== 'number' || typeof running !== 'boolean') {
    return new Response('Missing or invalid parameters', { status: 400 })
  }

  await ctx.runMutation(internal.games.setScraperRunningInternal, {
    numeric_id: game_id,
    running,
  })

  return Response.json({ success: true })
})

http.route({
  path: '/scraper-status',
  method: 'POST',
  handler: setScraperStatus,
})

http.route({
  path: '/embeddings',
  method: 'GET',
  handler: getEmbeddingsForGame,
})

export default http
