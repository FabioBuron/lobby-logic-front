'use client'

import React from 'react'
import { ClerkProvider } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { esES, enUS } from '@clerk/localizations'

// Overrides para asegurar que "Connected Accounts" y otras secciones
// se traduzcan de manera impecable al español si el paquete base las omite.
const customEsES = {
  ...esES,
  userProfile: {
    ...esES.userProfile,
    emailAddressPage: {
      ...esES.userProfile?.emailAddressPage,
      formHint: "Tendrás que verificar esta dirección de correo electrónico antes de poder añadirla a tu cuenta.",
    },
    connectedAccounts: {
      title: "Cuentas conectadas",
      subtitle: "Gestiona tus cuentas sociales y servicios externos vinculados",
      subtitle__social: "Gestiona tus cuentas sociales externas",
      subtitle__enterprise: "Gestiona tus cuentas de empresa externas",
    }
  }
}

export function ClerkLocalizationWrapper({ children }: { children: React.ReactNode }) {
  const { language } = useTranslation()
  
  // Eliminamos key={language} para evitar que todo el árbol de hijos (incluyendo settings)
  // se desmonte y pierda el estado (como la pestaña activa y el mensaje de éxito).
  // La propiedad localization es reactiva por sí misma en Clerk v5.
  return (
    <ClerkProvider localization={language === 'es' ? customEsES : enUS}>
      {children}
    </ClerkProvider>
  )
}
