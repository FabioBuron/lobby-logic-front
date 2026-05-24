'use client'

import { useEffect } from 'react'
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

  useEffect(() => {
    const urlTheme = searchParams.get('theme')
    
    if (urlTheme === 'dark' || urlTheme === 'light') {
      // Si el tema de la URL es diferente al actual, lo forzamos
      if (urlTheme !== theme) {
        // En lugar de toggle, necesitamos una forma de setear el tema directamente
        // pero como solo tenemos toggleTheme, lo usamos si es necesario.
        // O mejor: actualizamos el DOM y localStorage y dejamos que el estado se sincronice.
        
        document.documentElement.setAttribute('data-theme', urlTheme)
        localStorage.setItem('theme', urlTheme)
        
        // Para sincronizar el estado de React sin añadir una nueva función al context:
        // Si queremos pasar de light a dark y estamos en light -> toggle
        // Si queremos pasar de dark a light y estamos en dark -> toggle
        if (urlTheme !== theme) {
          toggleTheme()
        }
      }
    }
  }, [searchParams, theme, toggleTheme])

  return null
}
