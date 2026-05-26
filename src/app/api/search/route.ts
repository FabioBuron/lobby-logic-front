import { auth } from '@clerk/nextjs/server'
import { fetchAction, fetchMutation, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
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

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  // 1. Rate Limit persistente (Audit B6 + GitHub Integration)
  const { success } = await fetchMutation(
    api.rateLimit.consume, 
    { key: `search-${userId}`, limit: 30, windowMs: 60000 }, 
    { token }
  )
  if (!success) {
    return Response.json({ error: 'Demasiadas peticiones. Inténtalo en un minuto.' }, { status: 429 })
  }

  const body = await req.json().catch(() => ({}))
  const validated = searchSchema.safeParse(body)

  if (!validated.success) {
    return Response.json(
      { error: validated.error.issues[0]?.message ?? 'Payload invalido' },
      { status: 422 }
    )
  }

  const { query: rawQuery, game_id, limit, min_score } = validated.data

  try {
    // 0. Pre-procesado de listas numeradas (Ayuda a la segmentación semántica)
    // Convertimos "1. " o "1." al final de frase en un salto de línea
    const query = rawQuery.replace(/(\d+)\.\s*/g, '$1.\n')
    // 2. Validar que el usuario es dueño del juego
    const games = await fetchQuery(api.games.listGames, {}, { token })
    const numericGameId = typeof game_id === 'number' ? game_id : Number(game_id)
    const game = games.find((g: any) => g._id === game_id || g.numeric_id === numericGameId)
    if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

    // 3. Query expansion —  Generar vector (Llamada al microservicio de Embeddings)
    const apiSecret = (process.env.SEARCH_API_SECRET ?? process.env.API_SECRET)!

    function normalize(s: string) {
      return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    }

    function expandQuery(q: string): string[] {
      const base = q.trim()
      const norm = normalize(base)
      const tokens = norm.split(/\s+/).filter(t => t.length > 3)
      const variants = new Set<string>([base, norm])
      // subqueries por token significativo
      tokens.forEach(t => variants.add(t))
      // bigrams
      for (let i = 0; i < tokens.length - 1; i++) {
        variants.add(`${tokens[i]} ${tokens[i+1]}`)
      }
      return Array.from(variants).slice(0, 5) // max 5 variantes
    }

    const variants = expandQuery(query)

    // 4. Embeddings en paralelo
    const vectorResults = await Promise.allSettled(
      variants.map(v =>
        fetch(`${process.env.SEARCH_API_URL}/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
          body: JSON.stringify({ query: v, game_id: game.numeric_id }),
        }).then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      )
    )

    const vectors = vectorResults
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map(r => r.value.vector as number[])

    if (vectors.length === 0) throw new Error('Error al generar embeddings')

    // 5. Búsquedas en Convex en paralelo
    const searchResults = await Promise.allSettled(
      vectors.map(vector =>
        fetchAction(
          api.search.semanticSearch,
          { query_vector: vector, game_id: game.numeric_id, limit, min_score },
          { token }
        )
      )
    )

    // 6. RRF fusion + keyword boost
    const RRF_K = 60
    const scores = new Map<string, number>()
    const chunkMap = new Map<string, any>()

    searchResults.forEach((res, _i) => {
      if (res.status !== 'fulfilled') return
      res.value.chunks.forEach((chunk: any, rank: number) => {
        const id = chunk.chunk_id
        chunkMap.set(id, chunk)
        const rrf = 1 / (RRF_K + rank + 1)
        scores.set(id, (scores.get(id) ?? 0) + rrf)
      })
    })

    // Keyword boost — si el chunk contiene el término literal
    const queryLower = normalize(query)
    for (const [id, chunk] of chunkMap) {
      const text = normalize(chunk.chunk_text ?? '')
      if (text.includes(queryLower)) {
        scores.set(id, (scores.get(id) ?? 0) + 0.3)
      }
      // boost por token individual
      queryLower.split(/\s+/).forEach(token => {
        if (token.length > 2 && text.includes(token)) {
          scores.set(id, (scores.get(id) ?? 0) + 0.1)
        }
      })
    }

    // Ordenar y reconstruir respuesta
    const sortedIds = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id)

    const finalChunks = sortedIds
      .map(id => ({ ...chunkMap.get(id), score: chunkMap.get(id).score ?? 0 }))
      .filter(c => c.score >= min_score)

    const messageIds = new Set(finalChunks.map((c: any) => c.message?._id).filter(Boolean))
    const messages = Array.from(messageIds).map(mid =>
      finalChunks.find((c: any) => c.message?._id === mid)?.message
    ).filter(Boolean)

    return Response.json({ chunks: finalChunks, messages })
  } catch (err: any) {
    console.error('Search error:', err)
    return Response.json({ error: err.message ?? 'Internal search error' }, { status: 500 })
  }
}
