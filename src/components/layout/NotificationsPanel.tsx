'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { formatDistanceToNow } from 'date-fns'
import { es, enUS } from 'date-fns/locale'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { 
  IconClose, 
  IconSemantic, 
  IconVolume 
} from './LayoutIcons'

type Notification = {
  _id: string
  _creationTime: number
  game_id: number
  alert_name: string
  alert_type: 'semantic' | 'volume'
  read: boolean
  message_id?: string
  matched_chunk?: string
  match_score?: number
  volume_count?: number
  volume_label?: string
}

interface NotificationsPanelProps {
  onClose: () => void
  games: Array<{ _id: string; numeric_id: number }> | undefined
}

export default function NotificationsPanel({ onClose, games }: NotificationsPanelProps) {
  const { isLoaded, isSignedIn } = useAuth()
  const notifications = useQuery(
    api.alerts.listNotifications, 
    isLoaded && isSignedIn ? { limit: 30 } : 'skip'
  ) as Notification[] | undefined
  const markAsRead = useMutation(api.alerts.markAsRead)
  const markAllAsRead = useMutation(api.alerts.markAllAsRead)
  const { push } = useRouter()
  const { t, language } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  async function handleNotificationClick(n: Notification) {
    await markAsRead({ notificationIds: [n._id as any] })
    onClose()

    // Resolver el _id de Convex del juego a partir del numeric game_id
    const convexGameId = games?.find(g => g.numeric_id === n.game_id)?._id
    if (!convexGameId) return

    if (n.alert_type === 'volume' && n.volume_label) {
      // Navegar al feed filtrado por la etiqueta que disparó el volumen
      push(`/games/${convexGameId}/feed?labels=${encodeURIComponent(n.volume_label)}`)
    } else if (n.alert_type === 'semantic' && n.message_id) {
      // n.message_id ahora es el _id real de Convex (D8)
      // Navegar al feed del juego enfocando el mensaje
      push(`/games/${convexGameId}/feed?messageId=${n.message_id}`)
    }
  }

  const unread = notifications?.filter(n => !n.read) ?? []
  const all = notifications ?? []

  return (
    <div 
      ref={ref} 
      className="notifications-panel"
      style={{
        position: 'absolute',
        top: 'calc(100% + 8px)',
        right: 0,
        width: 340,
        maxHeight: 520,
        backgroundColor: 'var(--color-surface-card)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        boxShadow: '0 10px 30px rgba(0,0,0,0.1)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 82,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '14px var(--space-md)',
        borderBottom: '1px solid var(--color-hairline)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-ink)' }}>Notificaciones</span>
          {unread.length > 0 && (
            <span style={{
              backgroundColor: 'var(--color-primary)',
              color: 'var(--color-on-primary)',
              fontSize: 11,
              fontWeight: 600,
              padding: '1px 6px',
              borderRadius: 'var(--rounded-full)',
            }}>{unread.length}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
          {unread.length > 0 && (
            <button
              onClick={() => markAllAsRead({})}
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 12 }}
            >
              Marcar todas
            </button>
          )}
          <button onClick={onClose} className="btn btn-ghost btn-sm" style={{ padding: '4px 6px' }}>
            <IconClose size={14} />
          </button>
        </div>
      </div>

      {/* Lista */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {!notifications ? (
          <div style={{ padding: 'var(--space-xl)', textAlign: 'center', color: 'var(--color-muted)' }}>
            <span className="text-body-sm">Cargando…</span>
          </div>
        ) : all.length === 0 ? (
          <div style={{ padding: 'var(--space-xl)', textAlign: 'center', color: 'var(--color-muted)' }}>
            <span className="text-body-sm">Sin notificaciones</span>
          </div>
        ) : (
          all.map((n) => (
            <button
              key={n._id}
              onClick={() => handleNotificationClick(n)}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: 'var(--space-sm) var(--space-md)',
                backgroundColor: n.read ? 'transparent' : 'rgba(204,120,92,0.04)',
                cursor: 'pointer',
                border: 'none',
                borderBottom: '1px solid var(--color-hairline-soft)',
                transition: 'background-color var(--transition-fast)',
              }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-surface-soft)')}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = n.read ? 'transparent' : 'rgba(204,120,92,0.04)')}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-xs)' }}>
                {/* Indicador no leída */}
                <div style={{
                  width: 6, height: 6, borderRadius: '50%', marginTop: 5, flexShrink: 0,
                  backgroundColor: n.read ? 'transparent' : 'var(--color-primary)',
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 3 }}>
                    <span style={{ color: n.alert_type === 'semantic' ? 'var(--color-accent-teal)' : 'var(--color-accent-amber)' }}>
                      {n.alert_type === 'semantic' ? <IconSemantic /> : <IconVolume />}
                    </span>
                    <span className="text-caption" style={{ color: 'var(--color-body-strong)', fontWeight: 500 }}>
                      {n.alert_name}
                    </span>
                  </div>

                  {n.alert_type === 'semantic' && n.matched_chunk && (
                    <p className="text-body-sm" style={{
                      color: 'var(--color-body)',
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      marginBottom: 4,
                    }}>
                      {n.matched_chunk}
                    </p>
                  )}

                  {n.alert_type === 'volume' && (
                    <p className="text-body-sm" style={{ color: 'var(--color-body)', marginBottom: 4 }}>
                      <strong>{n.volume_count}</strong> mensajes de <span className={`badge badge-${(n.volume_label ?? '').toLowerCase()}`}>{n.volume_label}</span> en la última hora
                    </p>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
                      {formatDistanceToNow(new Date(n._creationTime), { addSuffix: true, locale: language === 'en' ? enUS : es })}
                    </span>
                    {n.alert_type === 'semantic' && n.match_score && (
                      <span className="badge badge-info" style={{ fontSize: 10 }}>
                        {Math.round(n.match_score * 100)}% match
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  )
}
