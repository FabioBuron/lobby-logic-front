import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { internal } from './_generated/api'

const http = httpRouter()

export const ingestBatch = httpAction(async (ctx, request) => {
  // 1. Auth antes de parsear body
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INGEST_API_KEY) {
    return new Response('Unauthorized', { status: 401 })
  }

  // 2. Parse y validación de body
  let body: any
  try {
    body = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  
  const msgItems = body?.messages

  if (!Array.isArray(msgItems)) {
    return new Response('Missing or invalid "messages" array', { status: 400 })
  }

  // 3. Lógica
  const result = await ctx.runMutation(internal.messages.insertBatchInternal, { items: msgItems })
  
  // Analizar alertas en segundo plano
  // Transformar chunks insertados para evaluación
  const alertItems = result.newChunks.map((c: any) => ({
    game_id: c.game_id,
    labels: c.labels,
    embedding: c.embedding,
    text: c.chunk_text,
    message_id: c.message_id,
  }))

  await ctx.runMutation(internal.alerts.checkAlertsInternal, { items: alertItems })

  return Response.json({ success: true, count: result.count })
})

http.route({
  path: '/ingest',
  method: 'POST',
  handler: ingestBatch,
})

// Negar CORS explícitamente para este endpoint server-to-server
http.route({
  path: '/ingest',
  method: 'OPTIONS',
  handler: httpAction(async () => new Response(null, { status: 405 })),
})

export default http
