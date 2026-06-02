import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { dedupeClusters } from '@/lib/insights'

export async function POST(req: NextRequest) {
  try {
    const { userId, getToken } = await auth()
    if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

    const body = await req.json()
    const { 
      gameId, 
      labelFilter, 
      eps = 0.18, 
      minSamples = 3,
      targetMaxSize = 30,
      pruneJunk = false,
      limit = 800
    } = body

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

    const params = new URLSearchParams({ 
      game_id: String(game.numeric_id),
      limit: String(limit)
    })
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
      body: JSON.stringify({
        chunks,
        eps,
        min_samples: minSamples,
        max_clusters: 20,
        target_max_size: targetMaxSize,
        prune_junk: pruneJunk,
      }),
    })

    if (!clusterResp.ok) {
      return Response.json({ error: `Error en motor de clustering: ${clusterResp.status}` }, { status: 502 })
    }

    const result = await clusterResp.json()
    const rawClusters: any[] = result.clusters ?? []

    // 4. Hidratar metadatos de mensajes para dedup temporal
    const messageIds = new Set<string>()
    for (const c of rawClusters) {
      for (const m of (c.members ?? [])) {
        if (m.message_id) messageIds.add(m.message_id)
      }
    }

    let metaIndex = new Map<string, any>()
    if (messageIds.size > 0) {
      const meta = await fetchQuery(
        api.messages.fetchMetadataByIds,
        { ids: Array.from(messageIds) as any },
        { token }
      )
      metaIndex = new Map(meta.map((m: any) => [m._id, m]))
    }

    const clusters = dedupeClusters(rawClusters, metaIndex)
    return Response.json({ clusters })
  } catch (error: any) {
    console.error('Error en API /api/insights:', error)
    return Response.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
