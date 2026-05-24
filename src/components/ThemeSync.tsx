'use client'

import { useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTheme } from './ThemeProvider'

/**
 * ThemeSync
 * Componente para sincronizar el tema de la aplicación con un parámetro de URL (?theme=dark|light).
 * Útil para comunicación entre subdominios (landing -> app).
 */
export function ThemeSync() {
  const searchParams = useSearchParams()
  const { theme, toggleTheme } = useTheme()
  const lastSyncedTheme = useRef<string | null>(null)

  useEffect(() => {
    const urlTheme = searchParams.get('theme')
    
    // Solo sincronizar si el parámetro existe y es distinto al último que sincronizamos
    if ((urlTheme === 'dark' || urlTheme === 'light') && urlTheme !== lastSyncedTheme.current) {
      if (urlTheme !== theme) {
        // Actualizamos el DOM y el estado
        document.documentElement.setAttribute('data-theme', urlTheme)
        localStorage.setItem('theme', urlTheme)
        toggleTheme()
      }
      // Marcamos este tema como ya sincronizado para no entrar en bucle
      lastSyncedTheme.current = urlTheme

      // Limpiar el parámetro de la URL de forma silenciosa
      const newUrl = window.location.pathname
      window.history.replaceState({}, '', newUrl)
    }
  }, [searchParams, theme, toggleTheme])

  return null
}
