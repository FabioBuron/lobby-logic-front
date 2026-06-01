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

const STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'y', 'o', 'pero', 'si', 'juego', 'partida', 'partidas',
  'solo', 'del', 'al', 'con', 'para', 'este', 'esta',
  'estos', 'estas', 'que', 'en', 'es', 'son', 'por',
  'como', 'muy', 'mas', 'menos', 'a', 'de'
])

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

      tokens.forEach(t => variants.add(t))
      for (let i = 0; i < tokens.length - 1; i++) {
        variants.add(`${tokens[i]} ${tokens[i + 1]}`)
      }

      return Array.from(variants).slice(0, 5)  // max 5 variantes genéricas
    }

    // HyDE: Generar comentarios hipotéticos si se dispone de Groq API Key
    async function hyde(q: string): Promise<string[]> {
      if (!process.env.GROQ_API_KEY) return []
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'llama-3.1-8b-instant',
            temperature: 0.7,
            messages: [{
              role: 'user',
              content: `Eres un jugador enfadado. Escribe 3 comentarios cortos, en jerga y con tacos, que un jugador real dejaría sobre: "${q}". Uno por línea, sin numerar.`,
            }],
          }),
        })
        if (!r.ok) return []
        const data = await r.json()
        return (data.choices?.[0]?.message?.content ?? '')
          .split('\n')
          .map((s: string) => s.trim())
          .filter(Boolean)
          .slice(0, 3)
      } catch {
        return []
      }
    }

    const variants = expandQuery(query)
    let allVariants = [...variants]
    if (process.env.GROQ_API_KEY) {
      const hypotheticals = await hyde(query)
      allVariants = [...variants, ...hypotheticals].slice(0, 10)
    }

    // 4. Embeddings en paralelo
    const vectorResults = await Promise.allSettled(
      allVariants.map(v =>
        fetch(`${process.env.SEARCH_API_URL}/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
          body: JSON.stringify({ query: v.replace(/\\/g, ''), game_id: game.numeric_id }),
        }).then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      )
    )

    const vectors = vectorResults
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map(r => r.value.vector as number[])

    if (vectors.length === 0) throw new Error('Error al generar embeddings')

    // Para aumentar el recall y permitir que los boosts rescaten elementos que se quedan cortos,
    // consultamos a Convex con un umbral ligeramente inferior al definitivo.
    const permissiveMinScore = Math.max(min_score - 0.15, 0.1)

    // 5. Búsquedas en Convex en paralelo
    const searchResults = await Promise.allSettled(
      vectors.map(vector =>
        fetchAction(
          api.search.semanticSearch,
          { query_vector: vector, game_id: game.numeric_id, limit: limit * 2, min_score: permissiveMinScore },
          { token }
        )
      )
    )

    // 6. RRF fusion + boosts (keyword & labels)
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

    // Aplicar boosts sobre el score de RRF (para ordenar) y sobre el score coseno (para superar el filtro min_score)
    const queryLower = normalize(query)
    for (const [id, chunk] of chunkMap) {
      const text = normalize(chunk.chunk_text ?? '')
      
      // A) Keyword boost de RRF para ordenamiento (exact match de la query entera)
      if (text.includes(queryLower)) {
        scores.set(id, (scores.get(id) ?? 0) + 0.3)
      }

      // B) Keyword boost de RRF por token individual
      queryLower.split(/\s+/).forEach(token => {
        if (token.length > 2 && text.includes(token)) {
          scores.set(id, (scores.get(id) ?? 0) + 0.1)
        }
      })

      // C) Calibración Min-Max basada en distribución real del modelo (768-dim)
      //    Aplicamos una raíz no lineal (potencia 0.35) para expandir los valores por encima del noise floor.
      const MIN_COSINE = 0.40
      const MAX_COSINE = 0.90
      const rawCosine = chunk.score ?? 0
      
      let calibrated = (rawCosine - MIN_COSINE) / (MAX_COSINE - MIN_COSINE)
      calibrated = Math.min(Math.max(calibrated, 0.0), 1.0)
      calibrated = Math.pow(calibrated, 0.35) // Expansión no lineal más agresiva

      // D) Boost multiplicativo atenuado sobre el score calibrado (libre de stopwords)
      const originalScore = calibrated
      let multiplier = 1.0

      if (text.includes(queryLower)) {
        multiplier += 0.15
      }

      const queryTokens = queryLower.split(/\s+/).filter(t => t.length > 2 && !STOPWORDS.has(t))
      const textWords = text.split(/\s+/).map(w => w.replace(/[^a-z0-9]/g, ''))

      queryTokens.forEach(token => {
        // Boost de coincidencia de keyword exacta
        if (text.includes(token)) {
          multiplier += 0.05
        }
        
        // E) Boost por coincidencia de prefijo (stem-like) para palabras similares multi-idioma (ej: dopamina/dopamine, ruso/Russian)
        if (token.length >= 3) {
          const prefix = token.substring(0, 3)
          const hasPrefixMatch = textWords.some(w => w.length >= 3 && !STOPWORDS.has(w) && w.substring(0, 3) === prefix && w !== token)
          if (hasPrefixMatch) {
            multiplier += 0.15 // Boost del 15% para raíces idénticas cruzadas
          }
        }
      })

      chunk.score = Math.min(originalScore * multiplier, 1.0)
    }

    // Ordenar y reconstruir respuesta aplicando el filtro min_score final sobre el score boosteado
    const sortedIds = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id)

    const finalChunks = sortedIds
      .map(id => ({ ...chunkMap.get(id), score: Math.min(chunkMap.get(id).score ?? 0, 1.0) }))
      .filter(c => c.score >= min_score)
      .sort((a: any, b: any) => b.score - a.score)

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
