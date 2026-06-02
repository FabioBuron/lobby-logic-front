// src/lib/insights.ts
export interface ClusterMember {
  id: string
  text: string
  message_id: string
  labels?: string[]
  score?: number
}
export interface RawCluster {
  cluster_id: number
  parent_id?: string | null   // namespaced "topic-N" (ver A5); nunca number
  size: number
  centroid_text: string
  labels: string[]
  examples?: ClusterMember[]
  members?: ClusterMember[]   // contrato nuevo
}
export interface MessageMeta {
  _id: string
  source_type: string
  channel_id?: string
  timestamp?: number
}
export interface FinalCluster {
  cluster_id: number
  parent_id?: string | null
  size: number
  centroid_text: string
  labels: string[]
  examples: ClusterMember[]
}

const THREAD_WINDOW_SECONDS = 300 // 5 min

/** Dedup temporal por hilo + recálculo de size/examples/título. Pura y testeable. */
export function dedupeClusters(
  rawClusters: RawCluster[],
  metaIndex: Map<string, MessageMeta>,
  opts: { minMembers?: number } = {},
): FinalCluster[] {
  const minMembers = opts.minMembers ?? 2
  const out: FinalCluster[] = []

  for (const cluster of rawClusters) {
    // Regresión del bug original: si no llega 'members', NO dejamos pasar el mega-grupo.
    const members = cluster.members ?? cluster.examples ?? []

    const enriched = members
      .map(m => ({ ...m, meta: metaIndex.get(m.message_id) }))
      .sort((a, b) => (a.meta?.timestamp ?? 0) - (b.meta?.timestamp ?? 0))

    const deduped: typeof enriched = []
    for (const m of enriched) {
      if (m.meta) {
        const dupIdx = deduped.findIndex(prev =>
          prev.meta &&
          prev.meta.source_type === m.meta!.source_type &&
          (prev.meta.channel_id ? prev.meta.channel_id === m.meta!.channel_id : true) &&
          Math.abs((m.meta!.timestamp ?? 0) - (prev.meta.timestamp ?? 0)) < THREAD_WINDOW_SECONDS,
        )
        if (dupIdx !== -1) {
          // nos quedamos con el texto más largo (más explicativo)
          if ((m.text?.length ?? 0) > (deduped[dupIdx].text?.length ?? 0)) deduped[dupIdx] = m
          continue
        }
      }
      deduped.push(m)
    }

    const finalMembers: ClusterMember[] = deduped.map(({ meta, ...rest }) => rest)
    if (finalMembers.length < minMembers) continue

    // Título: el más corto entre los de similitud fuerte (evita frases enormes)
    let centroidText = cluster.centroid_text
    const strong = finalMembers.filter(m => (m.text?.trim().length ?? 0) > 10)
    if (strong.length) {
      const maxSim = Math.max(...strong.map(m => m.score ?? 0.8))
      const cands = strong
        .filter(m => (m.score ?? 0.8) >= maxSim * 0.85)
        .sort((a, b) => a.text.length - b.text.length)
      if (cands[0]) centroidText = cands[0].text
    }

    const examples = [...finalMembers]
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 5)

    out.push({
      cluster_id: cluster.cluster_id,
      parent_id: cluster.parent_id ?? null,
      size: finalMembers.length,
      centroid_text: centroidText,
      labels: cluster.labels,
      examples,
    })
  }
  return out
}
