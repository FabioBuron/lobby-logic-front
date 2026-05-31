'use client'

import { useState, useOptimistic, startTransition } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams, useRouter } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import { es, enUS } from 'date-fns/locale'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { ALERT_VOLUME_LABELS, translateLabel } from '@/lib/labels'

// ─── Constantes ───────────────────────────────────────────────────────────────

type VolumeLabel = typeof ALERT_VOLUME_LABELS[number]

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconPlus({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconTrash({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M2 4h10M5 4V2.5h4V4M5.5 6.5v4M8.5 6.5v4M3 4l.7 7.5h6.6L11 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconSemantic({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="6" cy="6" r="2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M6 1v2M6 9v2M1 6h2M9 6h2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

function IconVolume({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <rect x="1" y="7" width="2" height="4" rx="0.5" fill="currentColor" />
      <rect x="5" y="4" width="2" height="7" rx="0.5" fill="currentColor" />
      <rect x="9" y="1" width="2" height="10" rx="0.5" fill="currentColor" />
    </svg>
  )
}

function IconSpinner({ size = 14 }: { size?: number }) {
  return (
    <span style={{
      display: 'inline-block', width: size, height: size,
      border: '2px solid rgba(255,255,255,0.25)',
      borderTopColor: 'currentColor',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
  )
}

// ─── Toggle switch ────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, disabled }: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: 36, height: 20,
        borderRadius: 10,
        backgroundColor: checked ? 'var(--color-primary)' : 'var(--color-hairline)',
        border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative',
        transition: 'background-color var(--transition-fast)',
        flexShrink: 0,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span style={{
        position: 'absolute',
        top: 2,
        left: checked ? 18 : 2,
        width: 16, height: 16,
        borderRadius: '50%',
        backgroundColor: 'white',
        transition: 'left var(--transition-fast)',
      }} />
    </button>
  )
}

// ─── Alert card ──────────────────────────────────────────────────────────────

function AlertCard({ alert, onToggle, onDelete }: {
  alert: any
  onToggle: (id: string, active: boolean) => void
  onDelete: (id: string) => void
}) {
  const { t, language } = useTranslation()
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    const message = language === 'en'
      ? `Delete alert "${alert.name}"?`
      : `¿Eliminar la alerta "${alert.name}"?`
    if (!confirm(message)) return
    setDeleting(true)
    await onDelete(alert._id)
    setDeleting(false)
  }

  return (
    <div style={{
      backgroundColor: alert.active ? 'var(--color-canvas)' : 'var(--color-surface-soft)',
      border: '1px solid var(--color-hairline)',
      borderLeft: `3px solid ${alert.active ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
      borderRadius: 'var(--rounded-lg)',
      padding: 'var(--space-md) var(--space-lg)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-sm)',
      opacity: alert.active ? 1 : 0.7,
      transition: 'opacity var(--transition-fast)',
    }}>
      {/* Fila superior: nombre + tipo + toggle */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-md)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 4 }}>
            {/* Tipo badge — contrato §9.2 usa 'type', no 'alert_type' */}
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
              textTransform: 'uppercase', letterSpacing: '0.8px',
              padding: '2px 6px', borderRadius: 'var(--rounded-sm)',
              backgroundColor: alert.type === 'semantic'
                ? 'rgba(93,184,166,0.1)' : 'rgba(232,165,90,0.1)',
              color: alert.type === 'semantic'
                ? 'var(--color-accent-teal)' : 'var(--color-accent-amber)',
              border: `1px solid ${alert.type === 'semantic'
                ? 'rgba(93,184,166,0.25)' : 'rgba(232,165,90,0.25)'}`,
            }}>
              {alert.type === 'semantic' ? <IconSemantic /> : <IconVolume />}
              {alert.type === 'semantic' ? t('semantic') : t('volume')}
            </span>
          </div>

          <p className="text-title-sm" style={{ color: 'var(--color-ink)' }}>
            {alert.name}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexShrink: 0 }}>
          <Toggle
            checked={alert.active}
            onChange={active => onToggle(alert._id, active)}
          />
          <button
            onClick={handleDelete}
            disabled={deleting}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--color-muted-soft)', padding: 4,
              transition: 'color var(--transition-fast)',
            }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--color-error)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--color-muted-soft)'}
            aria-label={language === 'en' ? 'Delete alert' : 'Eliminar alerta'}
          >
            <IconTrash />
          </button>
        </div>
      </div>

      {/* Configuración de la alerta */}
      <div style={{
        display: 'flex',
        gap: 'var(--space-lg)',
        paddingTop: 'var(--space-xs)',
        borderTop: '1px solid var(--color-hairline-soft)',
        flexWrap: 'wrap',
      }}>
        {alert.type === 'semantic' && (
          <>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {language === 'en' ? 'Monitored phrase' : 'Frase vigilada'}
              </p>
              <p className="text-body-sm" style={{ color: 'var(--color-body-strong)', fontStyle: 'italic' }}>
                "{alert.phrase}"
              </p>
            </div>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {language === 'en' ? 'Similarity threshold' : 'Umbral similitud'}
              </p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--color-accent-teal)' }}>
                {Math.round((alert.similarity_threshold ?? 0.82) * 100)}%
              </p>
            </div>
          </>
        )}
        {alert.type === 'volume' && (
          <>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {t('label')}
              </p>
              <span className={`badge badge-${(alert.label ?? '').toLowerCase()}`}>
                {alert.label}
              </span>
            </div>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {language === 'en' ? 'Messages/hour threshold' : 'Umbral mensajes/hora'}
              </p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--color-accent-amber)' }}>
                &gt; {alert.volume_threshold ?? 10}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Formulario de creación ───────────────────────────────────────────────────

function CreateAlertForm({ gameId, numericGameId, onCreated }: {
  gameId: string
  numericGameId: number
  onCreated: () => void
}) {
  const { t, language } = useTranslation()
  const [type, setType] = useState<'semantic' | 'volume'>('semantic')
  const [name, setName] = useState('')
  const [phrase, setPhrase] = useState('')
  const [threshold, setThreshold] = useState(0.35)
  const [label, setLabel] = useState<VolumeLabel>('Bug')
  const [volThreshold, setVolThreshold] = useState(10)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    if (type === 'semantic' && !phrase.trim()) return

    setLoading(true)
    setError(null)

    try {
      const body: Record<string, any> = {
        name: name.trim(),
        type,                    // contrato §9.3 usa 'type', no 'alert_type'
      }

      if (type === 'semantic') {
        body.phrase = phrase.trim()
        body.similarity_threshold = threshold   // nombre correcto según §9.3
      } else {
        body.label = label
        body.volume_threshold = volThreshold    // nombre correcto según §9.3
      }

      const res = await fetch(`/api/games/${gameId}/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        if (res.status === 503) {
          setError(language === 'en'
            ? 'The search engine is unavailable. Semantic alerts require the active engine to calculate the vector.'
            : 'El motor de búsqueda no está disponible. Las alertas semánticas requieren el motor activo para calcular el vector.')
        } else {
          setError(data.error ?? (language === 'en' ? 'Error creating alert' : 'Error al crear la alerta'))
        }
        return
      }

      // Reset form
      setName('')
      setPhrase('')
      setThreshold(0.82)
      setVolThreshold(10)
      onCreated()
    } catch {
      setError(language === 'en' ? 'Network error creating alert' : 'Error de red al crear la alerta')
    } finally {
      setLoading(false)
    }
  }

  const inputDarkStyle = {
    backgroundColor: 'var(--color-surface-dark-elevated)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 'var(--rounded-md)',
    color: 'var(--color-on-dark)',
    fontFamily: 'var(--font-sans)',
    fontSize: 14,
    padding: '9px 12px',
    width: '100%',
    outline: 'none',
  } as React.CSSProperties

  return (
    <div style={{
      backgroundColor: 'var(--color-surface-dark)',
      borderRadius: 'var(--rounded-lg)',
      border: '1px solid var(--color-hairline)',
      overflow: 'hidden',
      position: 'sticky',
      top: 24,
    }}>
      {/* Header del form */}
      <div style={{
        padding: 'var(--space-md) var(--space-lg)',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <p className="text-eyebrow" style={{ color: 'var(--color-on-dark-soft)' }}>
          {language === 'en' ? 'New alert' : 'Nueva alerta'}
        </p>
      </div>

      <form onSubmit={handleCreate} style={{
        padding: 'var(--space-lg)',
        display: 'flex', flexDirection: 'column', gap: 'var(--space-md)',
      }}>
        {/* Nombre */}
        <div>
          <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
            {language === 'en' ? 'Alert name' : 'Nombre de la alerta'}
          </label>
          <input
            style={inputDarkStyle}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={language === 'en' ? "E.g., Start crashes" : "Ej: Crashes al inicio"}
            required
            onFocus={e => e.target.style.borderColor = 'var(--color-primary)'}
            onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
          />
        </div>

        {/* Tipo */}
        <div>
          <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
            {language === 'en' ? 'Type' : 'Tipo'}
          </label>
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 'var(--rounded-md)',
            overflow: 'hidden',
          }}>
            {(['semantic', 'volume'] as const).map(typeOption => (
              <button
                key={typeOption} type="button" onClick={() => setType(typeOption)}
                style={{
                  padding: '8px 12px',
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.8px',
                  border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  backgroundColor: type === typeOption ? 'var(--color-primary)' : 'transparent',
                  color: type === typeOption ? 'var(--color-on-primary)' : 'var(--color-on-dark-soft)',
                  transition: 'all var(--transition-fast)',
                }}
              >
                {typeOption === 'semantic' ? <IconSemantic /> : <IconVolume />}
                {typeOption === 'semantic' ? t('semantic') : t('volume')}
              </button>
            ))}
          </div>
        </div>

        {/* Campos según tipo */}
        {type === 'semantic' ? (
          <>
            <div>
              <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
                {language === 'en' ? 'Phrase to monitor' : 'Frase a vigilar'}
              </label>
              <textarea
                style={{ ...inputDarkStyle, minHeight: 80, resize: 'vertical', lineHeight: 1.5 }}
                value={phrase}
                onChange={e => setPhrase(e.target.value)}
                placeholder={language === 'en' ? "E.g., game closes by itself" : "Ej: el juego se cierra solo"}
                required
                onFocus={e => e.target.style.borderColor = 'var(--color-primary)'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
            </div>
            <div>
              <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
                {language === 'en' ? 'Similarity threshold:' : 'Umbral similitud:'} <span style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-mono)' }}>{Math.round(threshold * 100)}%</span>
              </label>
              <input
                type="range" min={10} max={80} value={Math.round(threshold * 100)}
                onChange={e => setThreshold(Number(e.target.value) / 100)}
                style={{ width: '100%', accentColor: 'var(--color-primary)' }}
              />
              <p className="text-eyebrow" style={{ color: 'var(--color-on-dark-soft)', fontSize: 9, marginTop: 4 }}>
                {language === 'en' ? 'High values = only very precise matches' : 'Valores altos = solo coincidencias muy precisas'}
              </p>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
                {t('label')}
              </label>
              <select
                style={{ ...inputDarkStyle, cursor: 'pointer' }}
                value={label}
                onChange={e => setLabel(e.target.value as VolumeLabel)}
              >
                {ALERT_VOLUME_LABELS.map(l => (
                  <option key={l} value={l} style={{ backgroundColor: 'var(--color-surface-dark)' }}>{translateLabel(l)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" style={{ color: 'var(--color-on-dark-soft)', fontSize: 11, letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 6 }}>
                {language === 'en' ? 'Messages / hour threshold' : 'Umbral mensajes / hora'}
              </label>
              <input
                style={inputDarkStyle}
                type="number" min={1} value={volThreshold}
                onChange={e => setVolThreshold(Number(e.target.value))}
                onFocus={e => e.target.style.borderColor = 'var(--color-primary)'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
            </div>
          </>
        )}

        {error && (
          <div style={{
            padding: 'var(--space-sm) var(--space-md)',
            backgroundColor: 'rgba(198,69,69,0.12)',
            border: '1px solid var(--color-error)',
            borderRadius: 'var(--rounded-md)',
            display: 'flex',
            gap: 'var(--space-sm)',
            alignItems: 'center',
          }}>
            <span style={{ color: 'var(--color-error)', fontSize: 14 }}>⚠</span>
            <span className="text-label-sm" style={{ color: 'var(--color-on-dark)', fontSize: 12 }}>
              {error}
            </span>
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading}
          style={{ width: '100%', justifyContent: 'center', marginTop: 'var(--space-xs)' }}
        >
          {loading ? <IconSpinner size={14} /> : (
            <>
              <IconPlus size={12} />
              {type === 'semantic' 
                ? (language === 'en' ? 'Create semantic alert' : 'Crear alerta semántica') 
                : (language === 'en' ? 'Create volume alert' : 'Crear alerta de volumen')}
            </>
          )}
        </button>

        {type === 'semantic' && (
          <p className="text-eyebrow" style={{ color: 'var(--color-on-dark-soft)', fontSize: 9, textAlign: 'center' }}>
            {language === 'en' ? 'Requires active search engine · ~1s processing' : 'Requiere motor de búsqueda activo · ~1s de procesado'}
          </p>
        )}
      </form>
    </div>
  )
}

// ─── Historial de notificaciones ─────────────────────────────────────────────

function NotificationHistory({ gameNumericId }: { gameNumericId: number }) {
  const params = useParams()
  const gameId = params.gameId as string
  const { push } = useRouter()
  const { t, language } = useTranslation()

  const notifications = useQuery(api.alerts.listNotifications, {
    game_id: gameNumericId,
    limit: 20,
  })
  const markAllAsRead = useMutation(api.alerts.markAllAsRead)

  const unread = notifications?.filter((n: any) => !n.read).length ?? 0

  return (
    <div style={{
      backgroundColor: 'var(--color-canvas)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: 'var(--space-md) var(--space-lg)',
        borderBottom: '1px solid var(--color-hairline)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)' }}>
            {language === 'en' ? 'Notification history' : 'Historial de notificaciones'}
          </p>
          {unread > 0 && (
            <span style={{
              backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)',
              fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
              padding: '1px 5px', borderRadius: 'var(--rounded-full)',
            }}>
              {unread} {language === 'en' ? 'unread' : 'sin leer'}
            </span>
          )}
        </div>
        {unread > 0 && (
          <button
            onClick={() => markAllAsRead({ game_id: gameNumericId })}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: 11, color: 'var(--color-muted)' }}
          >
            {language === 'en' ? 'Mark all as read' : 'Marcar todas como leídas'}
          </button>
        )}
      </div>

      {!notifications ? (
        <div style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
          <span className="text-body-sm" style={{ color: 'var(--color-muted)' }}>{t('loading')}</span>
        </div>
      ) : notifications.length === 0 ? (
        <div style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
          <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
            {language === 'en' ? 'No notifications generated yet' : 'Sin notificaciones generadas aún'}
          </p>
        </div>
      ) : (
        <div>
          {notifications.map((n: any) => {
            const isClickable = n.message_id || (n.alert_type === 'volume' && n.volume_label)
            return (
              <div
                key={n._id}
                onClick={() => {
                  if (n.alert_type === 'semantic' && n.message_id) {
                    push(`/games/${gameId}/feed?messageId=${n.message_id}`)
                  } else if (n.alert_type === 'volume' && n.volume_label) {
                    push(`/games/${gameId}/feed?labels=${encodeURIComponent(n.volume_label)}`)
                  }
                }}
                style={{
                  padding: 'var(--space-sm) var(--space-lg)',
                  borderBottom: '1px solid var(--color-hairline-soft)',
                  backgroundColor: n.read ? 'transparent' : 'rgba(204,120,92,0.03)',
                  display: 'flex', gap: 'var(--space-sm)', alignItems: 'flex-start',
                  cursor: isClickable ? 'pointer' : 'default',
                  transition: 'background-color var(--transition-fast)',
                }}
                onMouseEnter={e => {
                  if (isClickable) {
                    e.currentTarget.style.backgroundColor = 'var(--color-surface-soft)'
                  }
                }}
                onMouseLeave={e => {
                  if (isClickable) {
                    e.currentTarget.style.backgroundColor = n.read ? 'transparent' : 'rgba(204,120,92,0.03)'
                  }
                }}
              >
                <div style={{
                  width: 5, height: 5, borderRadius: '50%', flexShrink: 0, marginTop: 6,
                  backgroundColor: n.read ? 'transparent' : 'var(--color-primary)',
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <span style={{ color: n.alert_type === 'semantic' ? 'var(--color-accent-teal)' : 'var(--color-accent-amber)' }}>
                        {n.alert_type === 'semantic' ? <IconSemantic /> : <IconVolume />}
                      </span>
                      <span className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>
                        {n.alert_name}
                      </span>
                    </div>
                    <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 9 }}>
                      {formatDistanceToNow(new Date(n._creationTime), { addSuffix: true, locale: language === 'en' ? enUS : es })}
                    </span>
                  </div>

                  {n.alert_type === 'semantic' && n.matched_chunk && (
                    <p className="text-body-sm" style={{
                      color: 'var(--color-muted)', fontSize: 12,
                      overflow: 'hidden', display: '-webkit-box',
                      WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                    }}>
                      {n.matched_chunk}
                    </p>
                  )}
                  {n.alert_type === 'semantic' && n.match_score && (
                    <span className="badge badge-info" style={{ fontSize: 9, marginTop: 3 }}>
                      {Math.round(n.match_score * 100)}% match
                    </span>
                  )}

                  {n.alert_type === 'volume' && (
                    <p className="text-body-sm" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
                      {language === 'en' ? (
                        <>
                          <strong style={{ color: 'var(--color-body-strong)' }}>{n.volume_count}</strong> messages of{' '}
                          <span className={`badge badge-${(n.volume_label ?? '').toLowerCase()}`} style={{ fontSize: 9 }}>
                            {n.volume_label}
                          </span>{' '}
                          in the last hour
                        </>
                      ) : (
                        <>
                          <strong style={{ color: 'var(--color-body-strong)' }}>{n.volume_count}</strong> mensajes de{' '}
                          <span className={`badge badge-${(n.volume_label ?? '').toLowerCase()}`} style={{ fontSize: 9 }}>
                            {n.volume_label}
                          </span>{' '}
                          en la última hora
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function AlertsPage() {
  const params = useParams()
  const gameId = params.gameId as string

  const { isLoaded, isSignedIn } = useAuth()
  const { t, language } = useTranslation()
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find((g: any) => g._id === gameId)

  const alertsRaw = useQuery(
    api.alerts.listAlerts,
    game ? { game_id: game.numeric_id } : 'skip'
  ) as any[] | undefined

  // Toggle optimista
  const setAlertActive = useMutation(api.alerts.setAlertActive)
  const deleteAlert = useMutation(api.alerts.deleteAlert)
  const [optimisticAlerts, applyOptimistic] = useOptimistic(
    alertsRaw ?? [],
    (state: any[], { id, active }: { id: string; active: boolean }) =>
      state.map(a => a._id === id ? { ...a, active } : a)
  )
  // ✅ DESPUÉS — con rollback y error visible
  async function handleToggle(id: string, active: boolean) {
    // Aplicar el estado optimista
    startTransition(() => {
      applyOptimistic({ id, active })
    })

    try {
      await setAlertActive({ alertId: id as any, active })
    } catch (err) {
      // Revertir el estado optimista — aplicar el estado contrario
      startTransition(() => {
        applyOptimistic({ id, active: !active })
      })
      console.error('Error al cambiar estado de alerta:', err)
      // Opcional: mostrar banner de error si tienes un estado de error en el componente
      // setToggleError(`No se pudo ${active ? 'activar' : 'desactivar'} la alerta`)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteAlert({ alertId: id as any })
    } catch {
      console.error('Error eliminando alerta')
    }
  }

  const activeCount = optimisticAlerts.filter(a => a.active).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
        <div>
          <p className="text-eyebrow" style={{ color: 'var(--color-primary)', marginBottom: 'var(--space-xs)' }}>
            {language === 'en' ? 'Alert configuration' : 'Configuración de alertas'}
          </p>
          <h2 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
            {t('alerts')}
          </h2>
        </div>
        {alertsRaw !== undefined && (
          <div style={{ display: 'flex', gap: 'var(--space-lg)' }}>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {language === 'en' ? 'Total' : 'Total'}
              </p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 700, color: 'var(--color-ink)' }}>
                {optimisticAlerts.length}
              </p>
            </div>
            <div>
              <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>
                {language === 'en' ? 'Active' : 'Activas'}
              </p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 700, color: 'var(--color-primary)' }}>
                {activeCount}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Grid principal ── */}
      <div className="data-alerts-grid" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 'var(--space-xl)',
        alignItems: 'start',
      }}>

        {/* Columna izquierda: lista */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {!alertsRaw ? (
            // Skeletons
            Array.from({ length: 3 }).map((_, i) => (
              <div key={'skel-' + i} style={{
                backgroundColor: 'var(--color-canvas)',
                border: '1px solid var(--color-hairline)',
                borderRadius: 'var(--rounded-lg)',
                padding: 'var(--space-md) var(--space-lg)',
              }}>
                <div className="skeleton" style={{ height: 18, width: '40%', marginBottom: 8 }} />
                <div className="skeleton" style={{ height: 14, width: '60%' }} />
              </div>
            ))
          ) : optimisticAlerts.length === 0 ? (
            <div style={{
              padding: 'var(--space-section)',
              backgroundColor: 'var(--color-surface-soft)',
              border: '1px dashed var(--color-hairline)',
              borderRadius: 'var(--rounded-lg)',
              textAlign: 'center',
            }}>
              <p className="text-title-sm" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)' }}>
                {t('no_alerts_config')}
              </p>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {language === 'en'
                  ? 'Create your first alert to receive real-time notifications.'
                  : 'Crea tu primera alerta para recibir notificaciones en tiempo real.'}
              </p>
            </div>
          ) : (
            optimisticAlerts.map(alert => (
              <AlertCard
                key={alert._id}
                alert={alert}
                onToggle={handleToggle}
                onDelete={handleDelete}
              />
            ))
          )}

          {/* Historial de notificaciones */}
          {game && (
            <div style={{ marginTop: 'var(--space-md)' }}>
              <NotificationHistory gameNumericId={game.numeric_id} />
            </div>
          )}
        </div>

        {/* Columna derecha: formulario */}
        {game && (
          <CreateAlertForm
            gameId={gameId}
            numericGameId={game.numeric_id}
            onCreated={() => { }}
          />
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @media (max-width: 900px) {
          [data-alerts-grid] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  )
}
