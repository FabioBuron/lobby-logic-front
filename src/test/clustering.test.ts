import { describe, test, expect, vi, beforeEach } from 'vitest'
import { getChunkEmbeddingsHandler } from '../../convex/clustering'

describe('Convex Query — getChunkEmbeddings', () => {
  let mockTake: any
  let mockEq: any
  let mockWithIndex: any
  let mockQuery: any
  let mockGet: any
  let mockCtx: any

  beforeEach(() => {
    mockTake = vi.fn()
    mockEq = vi.fn().mockReturnThis()
    mockWithIndex = vi.fn().mockReturnValue({ take: mockTake })
    mockQuery = vi.fn().mockReturnValue({ withIndex: mockWithIndex })
    mockGet = vi.fn().mockImplementation(async (id) => ({
      _id: id,
      chunk_text: 'Texto mockeado de oracion',
      message_id: 'msg_mock_id',
    }))

    mockCtx = {
      db: {
        query: mockQuery,
        get: mockGet,
      }
    }
  })

  test('Debería consultar vectores usando el índice by_game filtrando por game_id', async () => {
    mockTake.mockResolvedValue([])

    const result = await getChunkEmbeddingsHandler(mockCtx, {
      game_id: 1,
      limit: 10,
    })

    expect(mockQuery).toHaveBeenCalledWith('chunk_vectors')
    expect(mockWithIndex).toHaveBeenCalled()
    expect(mockTake).toHaveBeenCalledWith(10)
    expect(result).toEqual([])
  })

  test('Debería retornar sólo los campos mapeados requeridos para DBSCAN', async () => {
    const mockDbResponse = [
      {
        _id: 'vector1_id',
        chunk_id: 'chunk1_id',
        message_id: 'msg1_id',
        labels: ['Bug'],
        embedding: [0.1, 0.2, 0.3],
        game_id: 1
      }
    ]
    mockTake.mockResolvedValue(mockDbResponse)
    mockGet.mockResolvedValue({
      _id: 'chunk1_id',
      chunk_text: 'El juego se cierra solo',
      message_id: 'msg1_id',
    })

    const result = await getChunkEmbeddingsHandler(mockCtx, {
      game_id: 1,
      limit: 10,
    })

    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({
      id: 'chunk1_id',
      chunk_text: 'El juego se cierra solo',
      message_id: 'msg1_id',
      labels: ['Bug'],
      embedding: [0.1, 0.2, 0.3],
    })
    // No debe retornar campos sobrantes como game_id o vector1_id en la respuesta final
    expect((result[0] as any).game_id).toBeUndefined()
    expect((result[0] as any).vector1_id).toBeUndefined()
  })

  test('Debería multiplicar la cantidad de items leídos y filtrar en memoria si existe label_filter', async () => {
    const mockDbResponse = [
      { _id: 'v1', chunk_id: 'c1', message_id: 'm1', labels: ['Bug'], embedding: [0.1] },
      { _id: 'v2', chunk_id: 'c2', message_id: 'm2', labels: ['Performance'], embedding: [0.2] },
      { _id: 'v3', chunk_id: 'c3', message_id: 'm3', labels: ['Bug'], embedding: [0.3] },
    ]
    mockTake.mockResolvedValue(mockDbResponse)
    
    mockGet.mockImplementation(async (id: any) => ({
      _id: id,
      chunk_text: id === 'c1' ? 'Texto Bug 1' : id === 'c3' ? 'Texto Bug 3' : 'Otro',
      message_id: 'msg1_id',
    }))

    const result = await getChunkEmbeddingsHandler(mockCtx, {
      game_id: 1,
      label_filter: 'Bug',
      limit: 2,
    })

    // Al haber un label_filter, debe multiplicar el límite por 4 (2 * 4 = 8) al consultar la base de datos
    expect(mockTake).toHaveBeenCalledWith(8)
    
    // El resultado final debe contener sólo los de tipo 'Bug' y limitarse a la cantidad solicitada (limit: 2)
    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('c1')
    expect(result[0].chunk_text).toBe('Texto Bug 1')
    expect(result[1].id).toBe('c3')
    expect(result[1].chunk_text).toBe('Texto Bug 3')
  })
})
