'use client'

import { useState, useEffect } from 'react'
import { useSignIn, useSignUp, useClerk, useAuth } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconGoogle({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  )
}

function IconApple({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.057 12.72c.032 2.16 1.882 2.88 1.916 2.896-.016.053-.3 1.03-1.012 2.067-.614.896-1.25 1.787-2.255 1.804-.988.016-1.27-.589-2.395-.589-1.125 0-1.437.573-2.378.605-.972.033-1.684-.962-2.302-2.002-1.265-2.128-2.23-6.002-.931-8.257.646-2.242 2.946-3.663 5.06-3.7.83-.016 1.614.557 2.125.557.51 0 1.45-.688 2.453-.585 1.002.102 1.761.573 2.176 1.162-3.325 1.408-2.784 5.053-.049 6.255zM12.03 5.302c-.443-1.032-.016-2.133.228-2.704.912-.132 1.826.541 2.31 1.115.485.574.834 1.66.524 2.656-.96.115-1.996-.541-2.622-1.067z"/>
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

  const handleOAuth = async (provider: 'oauth_google' | 'oauth_apple') => {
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
      backgroundColor: '#faf9f5', // --color-canvas
      padding: 'var(--space-md)',
    }}>
      <div style={{
        width: '100%',
        maxWidth: 420,
        backgroundColor: 'var(--color-canvas)',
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
                onClick={() => handleOAuth('oauth_apple')}
                className="btn btn-secondary" 
                style={{ width: '100%', height: 44, justifyContent: 'center', gap: 10 }}
              >
                <IconApple />
                <span>Continuar con Apple</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)' }}>
              <div style={{ flex: 1, height: 1, backgroundColor: 'var(--color-hairline-soft)' }} />
              <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted-soft)' }}>O CON EMAIL</span>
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
                  <label className="label">Contraseña</label>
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
