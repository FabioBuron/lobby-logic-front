import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { internal } from './_generated/api'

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
  
  const msgItems = body?.messages

  if (!Array.isArray(msgItems)) {
    return new Response('Missing or invalid "messages" array', { status: 400 })
  }

  // 3. Lógica atómica (Audit B4: Evitar pérdida de alertas en reintentos)
  const result = await ctx.runMutation(internal.messages.ingestAndCheckAlertsInternal, { items: msgItems })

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
