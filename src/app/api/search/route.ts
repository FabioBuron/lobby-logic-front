import { auth } from '@clerk/nextjs/server'
import { fetchAction, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { rateLimit } from '@/lib/rateLimit'

export async function POST(req: Request) {
  const { userId, getToken } = await auth()
  if (!userId) return new Response('Unauthorized', { status: 401 })

  // 1. Rate Limit
  const { success } = rateLimit(`search-${userId}`, 30, 60000) // 30 req/min
  if (!success) {
    return Response.json({ error: 'Demasiadas peticiones. Inténtalo en un minuto.' }, { status: 429 })
  }

  const { query, game_id, limit = 10, min_score = 0.5 } = await req.json()
  if (!query) return Response.json({ error: 'Query vacía' }, { status: 400 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  try {
    // 2. Validar que el usuario es dueño del juego
    const games = await fetchQuery(api.games.listGames, {}, { token })
    const game = games.find(g => g._id === game_id || g.numeric_id === game_id)
    if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

    // 3. Generar vector (Llamada al microservicio de Embeddings)
    // En una implementación real, esto sería una llamada externa. 
    // Aquí simulamos o llamamos a un endpoint de IA.
    const vectorRes = await fetch(`${process.env.SEARCH_API_URL}/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.API_SECRET! },
      body: JSON.stringify({ text: query }),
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
