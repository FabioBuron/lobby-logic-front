import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { ClerkLocalizationWrapper } from '@/components/ClerkLocalizationWrapper'
import { ConvexClientProvider } from '@/components/ConvexClientProvider'
import { LocalizationProvider } from '@/lib/i18n/LocalizationContext'
import { ThemeProvider } from '@/components/ThemeProvider'
import { ThemeSync } from '@/components/ThemeSync'
import { Suspense } from 'react'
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
    <html lang="es" suppressHydrationWarning>
      <head />
      <body>
        <Script id="theme-loader" strategy="beforeInteractive" dangerouslySetInnerHTML={{
          __html: `
            (function() {
              try {
                var theme = localStorage.getItem('theme');
                var systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                var initialTheme = theme || systemTheme;
                document.documentElement.setAttribute('data-theme', initialTheme);
              } catch (e) {}
            })();
          `
        }} />
        <LocalizationProvider>
          <ClerkLocalizationWrapper>
            <ConvexClientProvider>
              <ThemeProvider>
                <Suspense fallback={null}>
                  <ThemeSync />
                </Suspense>
                {children}
              </ThemeProvider>
            </ConvexClientProvider>
          </ClerkLocalizationWrapper>
        </LocalizationProvider>
      </body>
    </html>
  )
}
