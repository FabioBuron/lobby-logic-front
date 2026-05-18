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

  const { type, name, phrase, similarity_threshold, label, volume_threshold } = validation.data

  // 2. Obtener numeric_id del juego (necesario para el embedding)
  const game = await fetchQuery(api.games.getGame, { gameId: convexId }, { token })
  if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

  // 3. Si es semántica, necesitamos el vector de la frase
  let embedding: number[] | undefined = undefined
  if (type === 'semantic' && phrase) {
    try {
      const vectorRes = await fetch(`${process.env.SEARCH_API_URL}/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.API_SECRET! },
        body: JSON.stringify({ query: phrase, game_id: game.numeric_id }),
      })
      if (!vectorRes.ok) throw new Error('Error al generar embedding para la alerta')
      const data = await vectorRes.json()
      embedding = data.vector
    } catch (err: any) {
      return Response.json({ error: err.message }, { status: 500 })
    }
  }

  // 4. Crear alerta en Convex
  const alertId = await fetchMutation(
    api.alerts.createAlert,
    {
      name,
      type,
      game_id: game.numeric_id,
      owner_id: userId,
      phrase: type === 'semantic' ? phrase : undefined,
      embedding: type === 'semantic' ? embedding : undefined,
      similarity_threshold: type === 'semantic' ? similarity_threshold : undefined,
      label: type === 'volume' ? label : undefined,
      volume_threshold: type === 'volume' ? volume_threshold : undefined,
    },
    { token }
  )
  return Response.json({ alertId })
}
