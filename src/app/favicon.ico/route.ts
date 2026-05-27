import { NextResponse } from 'next/server'

export const dynamic = 'force-static'

export function GET() {
  return new NextResponse(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="7" fill="#111827"/>
      <path d="M9 10h14v8H13l-4 4V10z" fill="#38bdf8"/>
      <circle cx="14" cy="14" r="1.5" fill="#111827"/>
      <circle cx="19" cy="14" r="1.5" fill="#111827"/>
    </svg>`,
    {
      headers: {
        'content-type': 'image/svg+xml',
        'cache-control': 'public, max-age=31536000, immutable',
      },
    },
  )
}
