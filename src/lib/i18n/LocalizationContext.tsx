'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { Language, TRANSLATIONS, TranslationKey } from './translations'

interface LocalizationContextType {
  language: Language
  setLanguage: (lang: Language) => void
  t: (key: TranslationKey) => string
  isLoaded: boolean
}

const LocalizationContext = createContext<LocalizationContextType | undefined>(undefined)

export const LocalizationProvider = ({ children }: { children: React.ReactNode }) => {
  const [language, setLanguage] = useState<Language>('es')
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('lobby-logic-lang')
    if (saved === 'en' || saved === 'es') {
      setLanguage(saved as Language)
    }
    setIsLoaded(true)
  }, [])

  const handleSetLanguage = useCallback((lang: Language) => {
    setLanguage(lang)
    localStorage.setItem('lobby-logic-lang', lang)
  }, [])

  const t = useCallback((key: TranslationKey) => {
    const translation = TRANSLATIONS[language][key]
    if (!translation) {
      // Fallback a inglés si no existe en el idioma actual
      return TRANSLATIONS['en'][key] || key
    }
    return translation
  }, [language])

  return (
    <LocalizationContext.Provider value={{ language, setLanguage: handleSetLanguage, t, isLoaded }}>
      {children}
    </LocalizationContext.Provider>
  )
}

export function useTranslation() {
  const context = useContext(LocalizationContext)
  if (context === undefined) {
    throw new Error('useTranslation must be used within a LocalizationProvider')
  }
  return context
}
