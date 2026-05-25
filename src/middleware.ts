import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const isPublicRoute = createRouteMatcher([
  '/login(.*)',
  '/register(.*)',
  '/sso-callback(.*)',
])

export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth()
  const path = req.nextUrl.pathname

  // ── Redirigir si ya está autenticado ──────────────────────────────────────
  if (userId && (path.startsWith('/login') || path.startsWith('/register'))) {
    const homeUrl = new URL('/', req.url)
    return NextResponse.redirect(homeUrl)
  }

  // ── Proteger rutas privadas ───────────────────────────────────────────────
  if (!isPublicRoute(req)) {
    if (!userId) {
      if (path.startsWith('/api')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 })
      }
      const url = new URL('/login', req.url)
      return NextResponse.redirect(url)
    }
    await auth.protect()  
  }
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
