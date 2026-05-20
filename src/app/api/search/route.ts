import { auth } from '@clerk/nextjs/server'
import { fetchAction, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { rateLimit } from '@/lib/rateLimit'
import { z } from 'zod'

const searchSchema = z.object({
  query: z.string().trim().min(1).max(500),
  game_id: z.union([z.string(), z.number()]),
  limit: z.number().int().min(1).max(50).default(10),
  min_score: z.number().min(0).max(1).default(0.5),
})

export async function POST(req: Request) {
  const { userId, getToken } = await auth()
  if (!userId) return new Response('Unauthorized', { status: 401 })

  // 1. Rate Limit
  const { success } = rateLimit(`search-${userId}`, 30, 60000) // 30 req/min
  if (!success) {
    return Response.json({ error: 'Demasiadas peticiones. Inténtalo en un minuto.' }, { status: 429 })
  }

  const body = await req.json().catch(() => ({}))
  const validated = searchSchema.safeParse(body)
  
  if (!validated.success) {
    return Response.json({ error: 'Parámetros inválidos', details: validated.error.format() }, { status: 400 })
  }

  const { query, game_id, limit, min_score } = validated.data
  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  try {
    // 2. Validar que el usuario es dueño del juego
    const games = await fetchQuery(api.games.listGames, {}, { token })
    const game = games.find(g => g._id === game_id || g.numeric_id === game_id)
    if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

    // 3. Generar vector (Llamada al microservicio de Embeddings)
    // Usamos API_SECRET según Auditoría D3
    const apiSecret = (process.env.API_SECRET || process.env.INGEST_API_KEY)!
    
    const vectorRes = await fetch(`${process.env.SEARCH_API_URL}/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
      body: JSON.stringify({ query, game_id: game.numeric_id }),
    })
    
    if (!vectorRes.ok) throw new Error('Error al generar embeddings')
    const { vector: queryVector } = await vectorRes.json()

    // 4. Ejecutar búsqueda en Convex
    const result = await fetchAction(
      api.search.semanticSearch, 
      { query_vector: queryVector, game_id: game.numeric_id, limit, min_score },
      { token }
    )
    return Response.json(result)
  } catch (err: any) {
    return Response.json({ error: err.message ?? 'Error en búsqueda' }, { status: 500 })
  }
}
