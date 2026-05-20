import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ src: string }> }
) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { src } = await params

  const ALLOWED = ['steam', 'reddit', 'discord'] as const
  type AllowedSrc = typeof ALLOWED[number]

  if (!ALLOWED.includes(src as AllowedSrc)) {
    return Response.json({ error: 'Fuente desconocida' }, { status: 404 })
  }

  const baseUrl = process.env[`${src.toUpperCase()}_API_URL`]

  if (!baseUrl) {
    return Response.json({ status: 'error', message: 'Configuración faltante' }, { status: 500 })
  }

  try {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { 'X-API-Key': (process.env.SCRAPER_API_SECRET ?? process.env.API_SECRET)! },
      next: { revalidate: 30 }
    })
    
    if (res.ok) {
      return Response.json({ status: 'ok' })
    }
    return Response.json({ status: 'error' }, { status: res.status })
  } catch {
    return Response.json({ status: 'down' }, { status: 503 })
  }
}
