import { describe, it, expect, beforeEach, vi } from 'vitest'
import { rateLimit } from './rateLimit'

describe('rateLimit Utility', () => {
  beforeEach(() => {
    // Como el cache es una constante interna en el módulo y no está exportada,
    // dependemos de que los tests usen keys diferentes o que el tiempo pase.
    // Una alternativa es usar vi.useFakeTimers() para controlar el paso del tiempo.
    vi.useFakeTimers()
  })

  it('allows requests within the limit', () => {
    const key = 'test-key-1'
    const limit = 2
    const windowMs = 1000

    const res1 = rateLimit(key, limit, windowMs)
    expect(res1.success).toBe(true)
    expect(res1.remaining).toBe(1)

    const res2 = rateLimit(key, limit, windowMs)
    expect(res2.success).toBe(true)
    expect(res2.remaining).toBe(0)
  })

  it('blocks requests exceeding the limit', () => {
    const key = 'test-key-2'
    const limit = 1
    const windowMs = 1000

    rateLimit(key, limit, windowMs)
    const res2 = rateLimit(key, limit, windowMs)
    
    expect(res2.success).toBe(false)
    expect(res2.remaining).toBe(0)
  })

  it('resets after the window expires', () => {
    const key = 'test-key-3'
    const limit = 1
    const windowMs = 1000

    rateLimit(key, limit, windowMs)
    
    // Adelantar el tiempo 1.1 segundos
    vi.advanceTimersByTime(1100)
    
    const res2 = rateLimit(key, limit, windowMs)
    expect(res2.success).toBe(true)
    expect(res2.remaining).toBe(0)
  })
})
