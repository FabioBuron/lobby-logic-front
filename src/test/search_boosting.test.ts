import { describe, test, expect } from 'vitest'

// Stopwords comunes a excluir de la lógica de boosting semántico
const STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'y', 'o', 'pero', 'si', 'juego', 'partida', 'partidas',
  'solo', 'del', 'al', 'con', 'para', 'este', 'esta',
  'estos', 'estas', 'que', 'en', 'es', 'son', 'por',
  'como', 'muy', 'mas', 'menos', 'a', 'de'
])

function normalize(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

// Simulación de la lógica de boosting vieja (aditiva)
function runSearchLegacy(query: string, rawChunks: any[], minScore: number) {
  const RRF_K = 60
  const scores = new Map<string, number>()
  const chunkMap = new Map<string, any>()

  // Simular la llegada de los chunks de una búsqueda semántica
  rawChunks.forEach((chunk, rank) => {
    const id = chunk.chunk_id
    // Clonamos para no mutar los originales en las pruebas
    chunkMap.set(id, { ...chunk })
    const rrf = 1 / (RRF_K + rank + 1)
    scores.set(id, (scores.get(id) ?? 0) + rrf)
  })

  const queryLower = normalize(query)
  for (const [id, chunk] of chunkMap) {
    const text = normalize(chunk.chunk_text ?? '')

    // A) Keyword boost (exact match de la query entera)
    if (text.includes(queryLower)) {
      scores.set(id, (scores.get(id) ?? 0) + 0.3)
      chunk.score = (chunk.score ?? 0) + 0.15
    }

    // B) Keyword boost por token individual (vulnerable a stopwords)
    queryLower.split(/\s+/).forEach(token => {
      if (token.length > 2 && text.includes(token)) {
        scores.set(id, (scores.get(id) ?? 0) + 0.1)
        chunk.score = (chunk.score ?? 0) + 0.05
      }
    })
  }

  // Ordenar según RRF score
  const sortedIds = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)

  // Formatear chunks finales y aplicar filtro min_score
  return sortedIds
    .map(id => ({ ...chunkMap.get(id), score: Math.min(chunkMap.get(id).score ?? 0, 1.0) }))
    .filter(c => c.score >= minScore)
    .sort((a: any, b: any) => b.score - a.score)
}

// Simulación de la lógica de boosting nueva (multiplicativa atenuada y libre de stopwords para chunk.score)
function runSearchOptimized(query: string, rawChunks: any[], minScore: number) {
  const RRF_K = 60
  const scores = new Map<string, number>()
  const chunkMap = new Map<string, any>()

  rawChunks.forEach((chunk, rank) => {
    const id = chunk.chunk_id
    chunkMap.set(id, { ...chunk })
    const rrf = 1 / (RRF_K + rank + 1)
    scores.set(id, (scores.get(id) ?? 0) + rrf)
  })

  const queryLower = normalize(query)
  for (const [id, chunk] of chunkMap) {
    const text = normalize(chunk.chunk_text ?? '')

    // 1. Mantener la lógica de RRF intacta para conservar el ranking semántico + léxico
    if (text.includes(queryLower)) {
      scores.set(id, (scores.get(id) ?? 0) + 0.3)
    }
    queryLower.split(/\s+/).forEach(token => {
      if (token.length > 2 && text.includes(token)) {
        scores.set(id, (scores.get(id) ?? 0) + 0.1)
      }
    })

    // 2. Nueva lógica de boosting multiplicativo y atenuado para chunk.score libre de stopwords
    const originalScore = chunk.score ?? 0
    let multiplier = 1.0

    // Boost por exact match completo de la consulta
    if (text.includes(queryLower)) {
      multiplier += 0.15
    }

    // Boost por tokens individuales válidos (excluyendo stopwords)
    queryLower.split(/\s+/).forEach(token => {
      if (token.length > 2 && !STOPWORDS.has(token) && text.includes(token)) {
        multiplier += 0.05
      }
    })

    chunk.score = Math.min(originalScore * multiplier, 1.0)
  }

  const sortedIds = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)

  return sortedIds
    .map(id => ({ ...chunkMap.get(id), score: Math.min(chunkMap.get(id).score ?? 0, 1.0) }))
    .filter(c => c.score >= minScore)
    .sort((a: any, b: any) => b.score - a.score)
}

describe('Simulación de Boosting de Búsqueda Semántica', () => {
  const query = 'el juego se cierra solo al entrar en partida'

  const mockChunks = [
    {
      chunk_id: 'crash_real',
      chunk_text: 'el juego se me cierra solo y crashea al escritorio sin error al entrar en partida',
      score: 0.65 // Coseno semántico alto
    },
    {
      chunk_id: 'falso_positivo',
      chunk_text: 'Un increíble juego muy divertido caótico, perfecto en su genero, lo único que no me gusta es el puto Steve, es un juego para un solo jugador, si quiero reiniciar mil veces mi partida...',
      score: 0.18 // Coseno semántico muy bajo, pero contiene 'juego', 'solo', 'partida'
    }
  ]

  const minScore = 0.30

  test('Lógica VIEJA (Aditiva): Infla el score del falso positivo y hace que pase incorrectamente el filtro min_score', () => {
    const results = runSearchLegacy(query, mockChunks, minScore)

    const realCrash = results.find(c => c.chunk_id === 'crash_real')
    const falsePositive = results.find(c => c.chunk_id === 'falso_positivo')

    expect(realCrash).toBeDefined()
    expect(falsePositive).toBeDefined()

    // El falso positivo se infló por encima del umbral min_score debido a las stopwords aditivas
    // "juego" (0.05) + "solo" (0.05) + "partida" (0.05) => +0.15 boost
    // 0.18 + 0.15 = 0.33, lo cual supera el minScore de 0.30
    expect(falsePositive!.score).toBeGreaterThanOrEqual(0.32)
    expect(results.length).toBe(2)
  })

  test('Lógica NUEVA (Multiplicativa & Sin Stopwords): Filtra el falso positivo manteniéndolo bajo y preserva el acierto real', () => {
    const results = runSearchOptimized(query, mockChunks, minScore)

    const realCrash = results.find(c => c.chunk_id === 'crash_real')
    const falsePositive = results.find(c => c.chunk_id === 'falso_positivo')

    // El acierto real debe pasar perfectamente
    expect(realCrash).toBeDefined()
    expect(realCrash!.score).toBeGreaterThan(0.60)

    // El falso positivo debe haber quedado filtrado (su score no debió subir porque todos los tokens coincidentes eran stopwords)
    expect(falsePositive).toBeUndefined()
    expect(results.length).toBe(1)
    expect(results[0].chunk_id).toBe('crash_real')
  })
})
