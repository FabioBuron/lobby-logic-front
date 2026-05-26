'use client'

import { useState, useEffect } from 'react'
import { useSignIn, useSignUp, useClerk, useAuth } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from '@/lib/i18n/LocalizationContext'

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconGoogle({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  )
}

function IconDiscord({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58 0 18.099a.082.082 0 0 0 .031.057c2.32 1.71 4.55 2.91 6.8 3.61a.066.066 0 0 0 .072-.023c.42-.69.81-1.42 1.15-2.18a.068.068 0 0 0-.037-.093c-1.15-.43-2.25-.94-3.32-1.52a.064.064 0 0 1-.006-.107c.22-.16.44-.32.65-.49a.065.065 0 0 1 .072-.008c4.27 1.95 9.02 1.95 13.27 0a.065.065 0 0 1 .072.008c.21.17.43.33.65.49a.064.064 0 0 1-.006.107c-1.07.58-2.17 1.09-3.32 1.52a.068.068 0 0 0-.037.093c.34.76.73 1.49 1.15 2.18a.066.066 0 0 0 .072.023c2.25-.7 4.48-1.9 6.8-3.61a.082.082 0 0 0 .031-.057c.37-5.32-.51-9.74-3.68-13.72a.07.07 0 0 0-.032-.027ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.41 0-1.33 1.01-2.41 2.16-2.41 1.18 0 2.16 1.08 2.16 2.41 0 1.33-1.01 2.41-2.16 2.41Zm7.96 0c-1.18 0-2.16-1.08-2.16-2.41 0-1.33 1.01-2.41 2.16-2.41 1.18 0 2.16 1.08 2.16 2.41 0 1.33-1.01 2.41-2.16 2.41Z" />
    </svg>
  )
}

function IconEye({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function IconEyeOff({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  )
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

type Mode = 'login' | 'register'

// ─── Componente principal ─────────────────────────────────────────────────────

export default function LoginPage() {
  const { push } = useRouter()
  const { t } = useTranslation()
  const { signIn, isLoaded: signInLoaded } = useSignIn()
  const { signUp, isLoaded: signUpLoaded } = useSignUp()
  const { setActive } = useClerk()
  const { isSignedIn, isLoaded: authLoaded } = useAuth()

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Para flujo de registro: verificación de email
  const [verifying, setVerifying] = useState(false)
  const [code, setCode] = useState('')

  useEffect(() => {
    if (isSignedIn) {
      window.location.href = '/'
    }
  }, [isSignedIn])

  if (!signInLoaded || !signUpLoaded || !authLoaded) return null

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleOAuth = async (provider: 'oauth_google' | 'oauth_discord') => {
    try {
      if (mode === 'login') {
        await signIn.authenticateWithRedirect({
          strategy: provider,
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
        })
      } else {
        await signUp.authenticateWithRedirect({
          strategy: provider,
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
        })
      }
    } catch (err: any) {
      console.error('Clerk OAuth error:', err)
      setError('Error al conectar con el proveedor')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      if (mode === 'login') {
        const result = await signIn!.create({ identifier: email, password })
        if (result.status === 'complete') {
          await setActive({ session: result.createdSessionId })
          window.location.href = '/'
        } else if (result.status === 'needs_first_factor' || result.status === 'needs_second_factor') {
          setError('Se requiere verificación adicional. Usa el portal de Clerk.')
        } else {
          setError(`Estado inesperado: ${result.status}`)
        }
      } else {
        const result = await signUp!.create({ emailAddress: email, password })
        if (result.status === 'complete') {
          await setActive({ session: result.createdSessionId })
          window.location.href = '/'
        } else {
          await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' })
          setVerifying(true)
        }
      }
    } catch (err: any) {
      console.error('Clerk submit error:', err)
      setError(err.errors?.[0]?.longMessage ?? 'Error en la operación')
    } finally {
      setLoading(false)
    }
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await signUp!.attemptEmailAddressVerification({ code })
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId })
        window.location.href = '/'
      }
    } catch (err: any) {
      console.error('Clerk verification error:', err)
      setError(err.errors?.[0]?.longMessage ?? 'Código incorrecto')
    } finally {
      setLoading(false)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'var(--color-canvas)', 
      padding: 'var(--space-md)',
    }}>
      <div style={{
        width: '100%',
        maxWidth: 420,
        backgroundColor: 'var(--color-surface-card)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-xl)',
        padding: 'var(--space-xl)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.04)',
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-xl)' }}>
          <div style={{ 
            display: 'inline-flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            height: 44,
            marginBottom: 'var(--space-md)'
          }}>
            <Image 
              src="/logo.svg" 
              alt="Lobby Logic" 
              width={36.6} 
              height={44} 
              style={{ imageRendering: 'pixelated', shapeRendering: 'crispEdges' } as any}
            />
          </div>
          <h2 className="text-display-sm" style={{ marginBottom: 4 }}>Lobby Logic</h2>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>Analytics · Auth</p>
        </div>

        {verifying ? (
          <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div style={{ textAlign: 'center', marginBottom: 'var(--space-sm)' }}>
              <h3 className="text-title-sm">Verifica tu email</h3>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>Hemos enviado un código a {email}</p>
            </div>
            
            <input
              className="input"
              style={{ textAlign: 'center', fontSize: 24, letterSpacing: 8, fontFamily: 'var(--font-mono)' }}
              placeholder="000000"
              value={code}
              onChange={e => setCode(e.target.value)}
              autoFocus
            />

            <button className="btn btn-primary" style={{ width: '100%', height: 44 }} disabled={loading}>
              {loading ? <Spinner /> : 'Verificar cuenta'}
            </button>
          </form>
        ) : (
          <>
            <h1 className="text-display-xs" style={{ textAlign: 'center', marginBottom: 'var(--space-lg)' }}>
              {mode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}
            </h1>

            {/* OAuth */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', marginBottom: 'var(--space-xl)' }}>
              <button 
                onClick={() => handleOAuth('oauth_google')}
                className="btn btn-secondary" 
                style={{ width: '100%', height: 44, justifyContent: 'center', gap: 10 }}
              >
                <IconGoogle />
                <span>Continuar con Google</span>
              </button>
              <button 
                onClick={() => handleOAuth('oauth_discord')}
                className="btn btn-secondary" 
                style={{ width: '100%', height: 44, justifyContent: 'center', gap: 10 }}
              >
                <IconDiscord />
                <span>Continuar con Discord</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)' }}>
              <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-hairline-soft)' }} />
              <span className="text-eyebrow" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', color: 'var(--color-muted)' }}>O CON EMAIL</span>
              <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-hairline-soft)' }} />
            </div>

            {/* Formulario */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              {error && (
                <div style={{ 
                  padding: '10px 14px', 
                  backgroundColor: 'rgba(198,69,69,0.05)', 
                  border: '1px solid rgba(198,69,69,0.2)',
                  borderRadius: 'var(--rounded-md)',
                  color: 'var(--color-error)',
                  fontSize: 13
                }}>
                  {error}
                </div>
              )}

              <div>
                <label className="label">Email</label>
                <input
                  type="email"
                  className="input"
                  placeholder="tu@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="label">{t('password')}</label>
                  {mode === 'login' && (
                    <Link href="#" className="text-caption" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>
                      ¿Olvidaste la contraseña?
                    </Link>
                  )}
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: 12, top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none', border: 'none',
                      color: 'var(--color-muted)',
                      cursor: 'pointer',
                      display: 'flex', alignItems: 'center'
                    }}
                  >
                    {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                  </button>
                </div>
              </div>

              {mode === 'register' && <div id="clerk-captcha" />}

              <button className="btn btn-primary" style={{ width: '100%', height: 44, marginTop: 'var(--space-sm)' }} disabled={loading}>
                {loading ? <Spinner /> : mode === 'login' ? 'Iniciar sesión' : 'Registrarse'}
              </button>
            </form>

            {/* Toggle Mode */}
            <p className="text-body-sm" style={{ textAlign: 'center', marginTop: 'var(--space-xl)', color: 'var(--color-muted)' }}>
              {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}
              {' '}
              <button
                onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
                style={{
                  background: 'none', border: 'none',
                  color: 'var(--color-primary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
              </button>
            </p>
          </>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}

function Spinner() {
  return (
    <div style={{
      display: 'inline-block',
      width: 14, height: 14,
      border: '2px solid var(--color-hairline)',
      borderTopColor: 'var(--color-primary)',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
  )
}
