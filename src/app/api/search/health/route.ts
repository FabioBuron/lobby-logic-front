export async function GET() {
  try {
    const res = await fetch(`${process.env.SEARCH_API_URL}/health`, {
      headers: { 'X-API-Key': process.env.API_SECRET! },
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return new Response(null, { status: 503 })
    return Response.json({ status: 'ok' })
  } catch {
    return new Response(null, { status: 503 })
  }
}
