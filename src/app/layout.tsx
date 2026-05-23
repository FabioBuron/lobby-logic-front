import type { Metadata, Viewport } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import { ConvexClientProvider } from '@/components/ConvexClientProvider'
import { LocalizationProvider } from '@/lib/i18n/LocalizationContext'
import './globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  title: 'Lobby Logic',
  description: 'Análisis de feedback de videojuegos en tiempo real',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <ClerkProvider>
          <ConvexClientProvider>
            <LocalizationProvider>
              {children}
            </LocalizationProvider>
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  )
}
