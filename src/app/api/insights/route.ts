import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'

export async function POST(req: NextRequest) {
  try {
    const { userId, getToken } = await auth()
    if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

    const body = await req.json()
    const { gameId, labelFilter, eps = 0.18, minSamples = 3 } = body

    if (!gameId) return Response.json({ error: 'gameId requerido' }, { status: 400 })

    const token = (await getToken({ template: 'convex' })) ?? undefined

    // 1. Resolver juego y verificar permisos
    const game = await fetchQuery(api.games.getGame, { gameId }, { token })
    if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

    // 2. Pedir embeddings a Convex vía HTTP action
    let convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? process.env.CONVEX_SITE_URL
    if (!convexSiteUrl && process.env.NEXT_PUBLIC_CONVEX_URL) {
      convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_URL.replace('.convex.cloud', '.convex.site')
    }
    if (!convexSiteUrl) {
      return Response.json({ error: 'CONVEX_SITE_URL no configurado' }, { status: 500 })
    }

    const ingestKey = process.env.INGEST_API_KEY ?? process.env.CONVEX_INGEST_API_KEY ?? process.env.API_SECRET
    if (!ingestKey) {
      return Response.json({ error: 'Clave API Ingesta no configurada' }, { status: 500 })
    }

    const params = new URLSearchParams({ game_id: String(game.numeric_id) })
    if (labelFilter) params.set('label', labelFilter)

    const embResp = await fetch(`${convexSiteUrl.replace(/\/$/, '')}/embeddings?${params}`, {
      headers: { 'x-api-key': ingestKey },
    })
    if (!embResp.ok) {
      return Response.json({ error: `Error obteniendo embeddings de Convex: ${embResp.status}` }, { status: 502 })
    }

    const { chunks } = await embResp.json()

    if (!chunks || chunks.length === 0) {
      return Response.json({ clusters: [] })
    }

    // 3. Llamar al motor DBSCAN en el VPS (server-side, no expuesto al cliente)
    const searchApiUrl = process.env.SEARCH_ENGINE_URL ?? process.env.SEARCH_API_URL
    if (!searchApiUrl) {
      return Response.json({ error: 'SEARCH_ENGINE_URL no configurado' }, { status: 500 })
    }

    const apiSecret = process.env.API_SECRET!

    const clusterResp = await fetch(`${searchApiUrl.replace(/\/$/, '')}/cluster`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiSecret,
      },
      body: JSON.stringify({ chunks, eps, min_samples: minSamples, max_clusters: 10 }),
    })

    if (!clusterResp.ok) {
      return Response.json({ error: `Error en motor de clustering (DBSCAN): ${clusterResp.status}` }, { status: 502 })
    }

    const result = await clusterResp.json()
    const rawClusters = result.clusters ?? []

    // 4. Deduplicar mensajes consecutivos que "comparten historial" semántico en Discord/chat
    const messageIds = new Set<string>()
    rawClusters.forEach((c: any) => {
      c.chunks?.forEach((ch: any) => {
        if (ch.message_id) messageIds.add(ch.message_id)
      })
    })

    const clustersFiltered = []

    if (messageIds.size > 0) {
      // Hidratar metadatos de los mensajes en lote
      const messagesMeta = await fetchQuery(
        api.messages.fetchMetadataByIds,
        { ids: Array.from(messageIds) as any },
        { token }
      )
      const metaIndex = new Map(messagesMeta.map((m: any) => [m._id, m]))

      for (const cluster of rawClusters) {
        const chunks = cluster.chunks ?? []
        
        // Hidratar metadatos y ordenar por fecha para analizar orden de los hilos de chat
        const enriched = chunks.map((ch: any) => ({
          ...ch,
          meta: metaIndex.get(ch.message_id)
        })).sort((a: any, b: any) => (a.meta?.timestamp ?? 0) - (b.meta?.timestamp ?? 0))

        const dedupedChunks: any[] = []

        for (const ch of enriched) {
          if (ch.meta) {
            // Comprobar si ya hay un chunk del mismo canal/plataforma en los últimos 5 minutos (300 segundos)
            const existingIdx = dedupedChunks.findIndex(prev => 
              prev.meta &&
              prev.meta.source_type === ch.meta.source_type &&
              (prev.meta.channel_id ? prev.meta.channel_id === ch.meta.channel_id : true) &&
              Math.abs((ch.meta.timestamp ?? 0) - (prev.meta.timestamp ?? 0)) < 300 // 5 min
            )

            if (existingIdx !== -1) {
              // Si es consecutivo (mismo hilo temporal), nos quedamos con el más largo (más explicativo)
              const existing = dedupedChunks[existingIdx]
              if ((ch.chunk_text?.length ?? 0) > (existing.chunk_text?.length ?? 0)) {
                dedupedChunks[existingIdx] = ch
              }
              continue // Omitir el duplicado semántico redundante
            }
          }
          dedupedChunks.push(ch)
        }

        // Limpiar la metadata temporal de la respuesta final devuelta al front
        const finalChunks = dedupedChunks.map(({ meta, ...rest }) => rest)

        // Si tras deduplicar quedan al menos 2 oraciones representativas, mantenemos el insight
        if (finalChunks.length >= 2) {
          clustersFiltered.push({
            ...cluster,
            size: finalChunks.length,
            chunks: finalChunks
          })
        }
      }
    } else {
      clustersFiltered.push(...rawClusters)
    }

    return Response.json({ clusters: clustersFiltered })
  } catch (error: any) {
    console.error('Error en API /api/insights:', error)
    return Response.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
