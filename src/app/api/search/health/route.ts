import { auth } from '@clerk/nextjs/server'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return new Response(null, { status: 401 })

  try {
    const res = await fetch(`${process.env.SEARCH_API_URL}/health`, {
      headers: { 'X-API-Key': (process.env.SEARCH_API_SECRET ?? process.env.API_SECRET)! },
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return new Response(null, { status: 503 })
    return Response.json({ status: 'ok' })
  } catch {
    return new Response(null, { status: 503 })
  }
}
