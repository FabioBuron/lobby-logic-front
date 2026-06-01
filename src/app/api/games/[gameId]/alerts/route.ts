import { fetchMutation, fetchQuery } from 'convex/nextjs'
import { api } from '@/convex/_generated/api'
import { auth } from '@clerk/nextjs/server'
import { Id } from '@/convex/_generated/dataModel'
import { NextRequest } from 'next/server'
import { alertSchema } from '@/lib/schemas'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const [{ userId, getToken }, { gameId }] = await Promise.all([auth(), params])
  if (!userId) return Response.json({ error: 'No autenticado' }, { status: 401 })

  const token = await getToken({ template: 'convex' })
  if (!token) return Response.json({ error: 'Token no disponible' }, { status: 401 })

  const convexId = gameId as Id<'games'>
  const body = await req.json()

  // 1. Validar esquema
  const validation = alertSchema.safeParse(body)
  if (!validation.success) {
    return Response.json({ error: validation.error.issues[0].message }, { status: 422 })
  }

  const data = validation.data

  // 2. Obtener numeric_id del juego (necesario para el embedding)
  const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  // 3. Si es semantica, necesitamos el vector de la frase
  let embedding: number[] | undefined = undefined
  if (data.type === 'semantic') {
    const searchApiSecret = process.env.SEARCH_API_SECRET ?? process.env.API_SECRET
    if (!searchApiSecret) {
      return Response.json({ error: 'SEARCH_API_SECRET/API_SECRET no configurado' }, { status: 500 })
    }

    try {
      const vectorRes = await fetch(`${process.env.SEARCH_API_URL}/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': searchApiSecret },
        body: JSON.stringify({ query: data.phrase.replace(/\\/g, ''), game_id: game.numeric_id }),
      })
      if (!vectorRes.ok) throw new Error('Error al generar embedding para la alerta')
      const embedData = await vectorRes.json()
      embedding = embedData.vector
    } catch (err: any) {
      return Response.json({ error: err.message }, { status: 500 })
    }
  }

  // 4. Crear alerta en Convex
  const alertId = await fetchMutation(
    api.alerts.createAlert,
    {
      name: data.name,
      type: data.type,
      game_id: game.numeric_id,
      phrase: data.type === 'semantic' ? data.phrase : undefined,
      embedding,
      similarity_threshold: data.type === 'semantic' ? data.similarity_threshold : undefined,
      label: data.type === 'volume' ? data.label : undefined,
      volume_threshold: data.type === 'volume' ? data.volume_threshold : undefined,
    },
    { token }
  )
  return Response.json({ alertId })
}
