import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { internal } from './_generated/api'

const http = httpRouter()

export const ingestBatch = httpAction(async (ctx, request) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const { messages: msgItems, api_key } = body

  // Validación de API Key
  if (api_key !== process.env.API_SECRET) {
    return new Response('Unauthorized', { status: 401 })
  }

  // Validación de estructura (Audit M11)
  if (!Array.isArray(msgItems)) {
    return new Response('Missing or invalid "messages" array', { status: 400 })
  }

  // Insertar en base de datos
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

  return new Response(JSON.stringify({ success: true, count: result.count }), { status: 200 })
})

http.route({
  path: '/ingest',
  method: 'POST',
  handler: ingestBatch,
})

export default http
