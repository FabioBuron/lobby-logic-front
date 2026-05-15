'use client'

import { useState } from 'react'
import { useSignIn, useSignUp, useClerk } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconGoogle() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M15.68 8.18c0-.57-.05-1.12-.14-1.64H8v3.1h4.31a3.68 3.68 0 0 1-1.6 2.42v2.01h2.6c1.52-1.4 2.4-3.46 2.4-5.9Z" fill="#4285F4" />
      <path d="M8 16c2.16 0 3.97-.72 5.3-1.94l-2.6-2.01c-.72.48-1.63.77-2.7.77-2.08 0-3.84-1.4-4.47-3.29H.85v2.07A8 8 0 0 0 8 16Z" fill="#34A853" />
      <path d="M3.53 9.53A4.8 4.8 0 0 1 3.28 8c0-.53.09-1.04.25-1.53V4.4H.85A8 8 0 0 0 0 8c0 1.29.31 2.51.85 3.6l2.68-2.07Z" fill="#FBBC05" />
      <path d="M8 3.18c1.17 0 2.22.4 3.05 1.2l2.28-2.28A8 8 0 0 0 .85 4.4L3.53 6.47C4.16 4.58 5.92 3.18 8 3.18Z" fill="#EA4335" />
    </svg>
  )
}

function IconApple() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M11.182 0c.07.9-.26 1.8-.78 2.46-.52.65-1.35 1.16-2.18 1.1-.1-.84.27-1.73.77-2.36C9.52.55 10.4.06 11.18 0ZM14 11.7c-.37.85-.56 1.23-1.04 1.97-.68 1.04-1.63 2.33-2.82 2.34-1.05.01-1.33-.69-2.76-.68-1.44.01-1.74.7-2.8.68-1.18-.01-2.09-1.18-2.77-2.22C.05 11.4-.2 8.87.7 7.14c.64-1.24 1.8-1.97 2.94-1.97 1.09 0 1.78.69 2.68.69.87 0 1.4-.7 2.65-.7 1.02 0 2.1.56 2.73 1.52C9.02 8 9.39 11.04 11 11.7H14Z" />
    </svg>
  )
}

function IconEye({ open }: { open: boolean }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5Z" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M2 2l12 12M6.5 6.6A2 2 0 0 0 9.4 9.5M4.2 4.3C2.7 5.3 1.7 6.8 1 8c1.3 2.5 3.9 5 7 5 1.3 0 2.5-.4 3.5-1M6.5 3.2A7 7 0 0 1 8 3c3.1 0 5.7 2.5 7 5-.5 1-1.3 2-2.3 2.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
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

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isLoaded = signInLoaded && signUpLoaded

  // ── Email + password ──────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!isLoaded) return
    setError(null)
    setLoading(true)

    try {
      if (mode === 'login') {
        const result = await signIn!.create({ identifier: email, password })
        if (result.status === 'complete') {
          await setActive({ session: result.createdSessionId })
          push('/')
        }
      } else {
        const result = await signUp!.create({ emailAddress: email, password })
        await result.prepareEmailAddressVerification({ strategy: 'email_code' })
        setVerifying(true)
      }
    } catch (err: any) {
      setError(err.errors?.[0]?.longMessage ?? 'Error de autenticación')
    } finally {
      setLoading(false)
    }
  }
  async function handleVerify(e: React.FormEvent) {
    e.preventDefault()
    if (!isLoaded) return
    setError(null)
    setLoading(true)
    try {
      const result = await signUp!.attemptEmailAddressVerification({ code })
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId })
        push('/')
      }
    } catch (err: any) {
      setError(err.errors?.[0]?.longMessage ?? 'Código incorrecto')
    } finally {
      setLoading(false)
    }
  }


  // ── OAuth ─────────────────────────────────────────────────────────────────

  async function handleOAuth(provider: 'oauth_google' | 'oauth_apple') {
    if (!isLoaded) return
    const key = provider === 'oauth_google' ? 'google' : 'apple'
    setOauthLoading(key)
    setError(null)

    try {
      if (mode === 'login') {
        await signIn!.authenticateWithRedirect({
          strategy: provider,
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
        })
      } else {
        await signUp!.authenticateWithRedirect({
          strategy: provider,
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
        })
      }
    } catch (err: any) {
      setError(err.errors?.[0]?.longMessage ?? 'Error con el proveedor')
      setOauthLoading(null)
    }
  }

  // ── Verificación de email ─────────────────────────────────────────────────

  if (verifying) {
    return (
      <AuthShell>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
          <div>
            <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
              Verificación
            </p>
            <h2 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
              Revisa tu email
            </h2>
            <p className="text-body-sm" style={{ color: 'var(--color-muted)', marginTop: 'var(--space-xs)' }}>
              Te hemos enviado un código de 6 dígitos a <strong style={{ color: 'var(--color-body-strong)' }}>{email}</strong>
            </p>
          </div>

          {error && <ErrorBanner message={error} />}

          <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div>
              <label className="label text-eyebrow" htmlFor="code" style={{ letterSpacing: '1.2px', textTransform: 'uppercase', fontSize: 11 }}>
                Código de verificación
              </label>
              <input
                id="code"
                className="input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 20, letterSpacing: 6, textAlign: 'center' }}
                autoComplete="one-time-code"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || code.length < 6}
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {loading ? 'Verificando…' : 'Verificar cuenta'}
            </button>
          </form>

          <button
            onClick={() => { setVerifying(false); setCode(''); setError(null) }}
            className="btn btn-ghost"
            style={{ width: '100%', justifyContent: 'center', color: 'var(--color-muted)' }}
          >
            ← Volver
          </button>
        </div>
      </AuthShell>
    )
  }

  // ── Formulario principal ──────────────────────────────────────────────────

  return (
    <AuthShell>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>

        {/* Header */}
        <div>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
            {mode === 'login' ? 'Acceso al sistema' : 'Crear cuenta'}
          </p>
          <h1 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
            {mode === 'login' ? 'Bienvenido de nuevo' : 'Empieza gratis'}
          </h1>
        </div>

        {error && <ErrorBanner message={error} />}

        {/* OAuth */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
          <OAuthButton
            icon={<IconGoogle />}
            label="Continuar con Google"
            loading={oauthLoading === 'google'}
            onClick={() => handleOAuth('oauth_google')}
          />
          <OAuthButton
            icon={<IconApple />}
            label="Continuar con Apple"
            loading={oauthLoading === 'apple'}
            onClick={() => handleOAuth('oauth_apple')}
          />
        </div>

        {/* Divider */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <div className="divider" style={{ flex: 1 }} />
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            o con email
          </span>
          <div className="divider" style={{ flex: 1 }} />
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="tu@email.com"
              autoComplete="email"
              required
              autoFocus
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-xs)' }}>
              <label className="label" htmlFor="password" style={{ margin: 0 }}>Contraseña</label>
              {mode === 'login' && (
                <Link
                  href="/forgot-password"
                  className="text-body-sm"
                  style={{ color: 'var(--color-primary)', textDecoration: 'none' }}
                >
                  ¿Olvidaste la contraseña?
                </Link>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                id="password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                style={{ paddingRight: 40 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--color-muted-soft)', padding: 4,
                }}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                <IconEye open={showPassword} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !isLoaded}
            style={{ width: '100%', justifyContent: 'center', marginTop: 'var(--space-xs)' }}
          >
            {loading
              ? (mode === 'login' ? 'Iniciando sesión…' : 'Creando cuenta…')
              : (mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta')
            }
          </button>
        </form>

        {/* Toggle login/register */}
        <p className="text-body-sm" style={{ color: 'var(--color-muted)', textAlign: 'center' }}>
          {mode === 'login' ? '¿No tienes cuenta? ' : '¿Ya tienes cuenta? '}
          <button
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null) }}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--color-primary)', fontWeight: 500, padding: 0,
              fontFamily: 'var(--font-sans)', fontSize: 'inherit',
            }}
          >
            {mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}
          </button>
        </p>
      </div>
    </AuthShell>
  )
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: 'var(--color-canvas)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'var(--space-lg)',
    }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        {/* Meta-label superior */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginBottom: 'var(--space-sm)', padding: '0 2px',
        }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            Lobby Logic · Auth
          </span>
          <span className="text-eyebrow" style={{ color: 'var(--color-success)', fontSize: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: 'var(--color-success)', display: 'inline-block' }} />
            Sistema activo
          </span>
        </div>

        {/* Card */}
        <div style={{
          backgroundColor: 'var(--color-surface-card)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          padding: 'var(--space-xl)',
        }}>
          {/* Logo */}
          <div style={{ textAlign: 'center', marginBottom: 'var(--space-xl)' }}>
            <div style={{
              width: 44, height: 44,
              backgroundColor: 'var(--color-ink)',
              borderRadius: 'var(--rounded-md)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto var(--space-sm)',
            }}>
              <span style={{
                fontFamily: 'var(--font-display)',
                color: 'var(--color-primary)',
                fontSize: 24, fontWeight: 400, lineHeight: 1,
              }}>L</span>
            </div>
            <span className="text-display-sm" style={{ color: 'var(--color-ink)', fontSize: 22 }}>Lobby Logic</span>
          </div>

          {children}
        </div>

        {/* Meta-label inferior */}
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          marginTop: 'var(--space-sm)', padding: '0 2px',
        }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            TLS 1.3 · Cifrado extremo a extremo
          </span>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            v2.1.0
          </span>
        </div>
      </div>
    </div>
  )
}

function OAuthButton({
  icon, label, loading, onClick,
}: {
  icon: React.ReactNode
  label: string
  loading: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="btn btn-secondary"
      style={{
        width: '100%',
        justifyContent: 'center',
        gap: 'var(--space-sm)',
        backgroundColor: 'var(--color-canvas)',
        opacity: loading ? 0.7 : 1,
      }}
    >
      {loading ? (
        <Spinner />
      ) : (
        <>
          {icon}
          <span>{label}</span>
        </>
      )}
    </button>
  )
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="banner banner-error">
      <span style={{ fontSize: 13 }}>⚠</span>
      <span className="text-body-sm">{message}</span>
    </div>
  )
}

function Spinner() {
  return (
    <span style={{
      display: 'inline-block',
      width: 14, height: 14,
      border: '2px solid var(--color-hairline)',
      borderTopColor: 'var(--color-primary)',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
  )
}

  )
}
