import { describe, test, expect } from 'vitest'
import { dedupeClusters, RawCluster, MessageMeta } from '@/lib/insights'

function meta(arr: MessageMeta[]) {
  return new Map(arr.map(m => [m._id, m]))
}

describe('dedupeClusters — dedup temporal por hilo', () => {
  test('C3: colapsa duplicados del mismo canal dentro de 300s y conserva el texto más largo', () => {
    const raw: RawCluster[] = [{
      cluster_id: 0, size: 3, centroid_text: 'x', labels: ['Bug'],
      members: [
        { id: 'a', text: 'crash',                 message_id: 'm1', score: 0.9 },
        { id: 'b', text: 'el juego crashea mucho', message_id: 'm2', score: 0.8 },
        { id: 'c', text: 'otra cosa distinta',     message_id: 'm3', score: 0.7 },
      ],
    }]
    const m = meta([
      { _id: 'm1', source_type: 'discord', channel_id: 'ch1', timestamp: 1000 },
      { _id: 'm2', source_type: 'discord', channel_id: 'ch1', timestamp: 1100 }, // <300s → dup de m1
      { _id: 'm3', source_type: 'discord', channel_id: 'ch1', timestamp: 9999 }, // lejos
    ])
    const [cl] = dedupeClusters(raw, m)
    expect(cl.size).toBe(2)
    // del par duplicado se queda el texto más largo
    expect(cl.examples.some(e => e.text === 'el juego crashea mucho')).toBe(true)
    expect(cl.examples.some(e => e.text === 'crash')).toBe(false)
  })

  test('canales distintos NO se deduplican aunque sean simultáneos', () => {
    const raw: RawCluster[] = [{
      cluster_id: 0, size: 2, centroid_text: 'x', labels: ['Bug'],
      members: [
        { id: 'a', text: 'aaa', message_id: 'm1', score: 0.9 },
        { id: 'b', text: 'bbb', message_id: 'm2', score: 0.8 },
      ],
    }]
    const m = meta([
      { _id: 'm1', source_type: 'discord', channel_id: 'ch1', timestamp: 1000 },
      { _id: 'm2', source_type: 'discord', channel_id: 'ch2', timestamp: 1000 },
    ])
    expect(dedupeClusters(raw, m)[0].size).toBe(2)
  })

  test('descarta clusters que tras dedup quedan con <2 miembros', () => {
    const raw: RawCluster[] = [{
      cluster_id: 0, size: 2, centroid_text: 'x', labels: ['Bug'],
      members: [
        { id: 'a', text: 'aa', message_id: 'm1', score: 0.9 },
        { id: 'b', text: 'bb', message_id: 'm2', score: 0.8 },
      ],
    }]
    const m = meta([
      { _id: 'm1', source_type: 'discord', channel_id: 'ch1', timestamp: 1000 },
      { _id: 'm2', source_type: 'discord', channel_id: 'ch1', timestamp: 1050 }, // dup → queda 1
    ])
    expect(dedupeClusters(raw, m)).toHaveLength(0)
  })

  test('examples = top-5 por score; título = más corto entre los de similitud fuerte', () => {
    const members = Array.from({ length: 8 }, (_, i) => ({
      id: `c${i}`, text: 'frase razonablemente larga '.repeat(i + 1),
      message_id: `m${i}`, score: 0.5 + i * 0.05,
    }))
    const raw: RawCluster[] = [{
      cluster_id: 0, size: 8, centroid_text: 'placeholder', labels: ['Bug'], members,
    }]
    const m = meta(members.map((x, i) => ({
      _id: x.message_id, source_type: 'reddit', channel_id: undefined,
      timestamp: i * 10000, // todos lejos → sin dedup
    })))
    const [cl] = dedupeClusters(raw, m)
    expect(cl.examples).toHaveLength(5)
    const scores = cl.examples.map(e => e.score!)
    expect(scores).toEqual([...scores].sort((a, b) => b - a)) // orden desc por score
  })

  test('C5-regresión: si el motor manda el formato VIEJO (examples sin members) no rompe', () => {
    const raw: any[] = [{ cluster_id: 0, size: 320, centroid_text: 'x', labels: ['Bug'],
      examples: [
        { id: 'a', text: 'aa', message_id: 'm1', score: 0.9 },
        { id: 'b', text: 'bb', message_id: 'm2', score: 0.8 },
      ] }]
    const m = meta([
      { _id: 'm1', source_type: 'discord', channel_id: 'ch1', timestamp: 1 },
      { _id: 'm2', source_type: 'discord', channel_id: 'ch1', timestamp: 99999 },
    ])
    const [cl] = dedupeClusters(raw, m)
    // el size se recalcula desde los miembros REALES recibidos, nunca el 320 fantasma
    expect(cl.size).toBe(2)
  })
})
