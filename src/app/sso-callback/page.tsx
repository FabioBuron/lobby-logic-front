'use client'

import { useEffect } from 'react'
import { useClerk } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'

/**
 * SSO Callback — recibe el redirect de Google/Apple OAuth de Clerk
 * y completa el flujo antes de redirigir al dashboard.
 *
 * BetterAuth drop-in: este archivo puede eliminarse —
 * BetterAuth gestiona el callback directamente en /api/auth/callback/[provider]
 */
export default function SSOCallbackPage() {
  const { handleRedirectCallback } = useClerk()
  const { push } = useRouter()

  useEffect(() => {
    handleRedirectCallback({
      signInFallbackRedirectUrl: '/',
      signUpFallbackRedirectUrl: '/',
    }).catch(() => push('/login'))
  }, [handleRedirectCallback, push])

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'var(--color-canvas)',
    }}>
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-md)' }}>
        <div style={{
          width: 32, height: 32,
          border: '2px solid var(--color-hairline)',
          borderTopColor: 'var(--color-primary)',
          borderRadius: '50%',
          animation: 'spin 0.7s linear infinite',
        }} />
        <span className="text-eyebrow" style={{ color: 'var(--color-muted)' }}>
          Completando acceso…
        </span>
        <div id="clerk-captcha" />
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
