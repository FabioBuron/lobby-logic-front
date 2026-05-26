'use client'

import { useState, useEffect } from 'react'
import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { useParams, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { IconSteam, IconDiscord, IconReddit } from '@/components/ui/Icons'

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconOverview({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <rect x="1" y="1" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.3" />
      <rect x="8" y="1" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.3" />
      <rect x="1" y="8" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.3" />
      <rect x="8" y="8" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

function IconMessages({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M2 2h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5l-3 2V3a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}

function IconSearch({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function IconBell({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M7 1.5A4 4 0 0 0 3 5.5v2L2 9h10l-1-1.5v-2A4 4 0 0 0 7 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M5.5 11a1.5 1.5 0 0 0 3 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function IconReview({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M2 4h10M2 7h6M2 10h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="11" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10 10l.7.7 1.3-1.2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconInsights({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M7 1.5L8.5 5.5L12.5 7L8.5 8.5L7 12.5L5.5 8.5L1.5 7L5.5 5.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function IconSettings({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M7 1v1.5M7 11.5V13M1 7h1.5M11.5 7H13M2.6 2.6l1.1 1.1M10.3 10.3l1.1 1.1M11.4 2.6l-1.1 1.1M3.7 10.3l-1.1 1.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}



// ─── Tab definition ───────────────────────────────────────────────────────────

type TabDef = {
  key: string
  label: string
  href: (gameId: string) => string
  icon: React.ReactNode
  exact?: boolean
  badge?: number
}

// ─── Componente de Tab ────────────────────────────────────────────────────────

export interface GameLayoutClientProps {
  children: React.ReactNode
}

export default function GameLayoutClient({ children }: GameLayoutClientProps) {
  const params = useParams()
  const pathname = usePathname()
  const gameId = params.gameId as string
  const { t, isLoaded: translationsLoaded } = useTranslation()

  const [isFocusActive, setIsFocusActive] = useState(false)

  useEffect(() => {
    const handleFocusMode = (e: Event) => {
      const customEvent = e as CustomEvent
      setIsFocusActive(!!customEvent.detail?.active)
    }
    window.addEventListener('lobby-logic-focus-mode', handleFocusMode)
    return () => {
      window.removeEventListener('lobby-logic-focus-mode', handleFocusMode)
    }
  }, [])

  const { isLoaded, isSignedIn } = useAuth()
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find((g: any) => g._id === gameId)
  const gameNumericId = game?.numeric_id

  const lowConfBadge = useQuery(
    api.messages.lowConfidenceBadge,
    gameNumericId != null ? { game_id: gameNumericId } : 'skip',
  )

  if (!translationsLoaded) return null

  const tabs: TabDef[] = [
    {
      key: 'overview',
      label: t('overview'),
      href: (id) => `/games/${id}`,
      icon: <IconOverview />,
      exact: true,
    },
    {
      key: 'feed',
      label: t('messages'),
      href: (id) => `/games/${id}/feed`,
      icon: <IconMessages />,
    },
    {
      key: 'search',
      label: t('search'),
      href: (id) => `/games/${id}/search`,
      icon: <IconSearch />,
    },
    {
      key: 'insights',
      label: t('insights'),
      href: (id) => `/games/${id}/insights`,
      icon: <IconInsights />,
    },
    {
      key: 'alerts',
      label: t('alerts'),
      href: (id) => `/games/${id}/alerts`,
      icon: <IconBell />,
    },
    {
      key: 'review',
      label: t('review'),
      href: (id) => `/games/${id}/review`,
      icon: <IconReview />,
      badge: lowConfBadge,
    },
    {
      key: 'settings',
      label: t('settings'),
      href: (id) => `/games/${id}/settings`,
      icon: <IconSettings />,
    },
  ]

  function isActive(tab: TabDef) {
    const href = tab.href(gameId)
    return tab.exact ? pathname === href : pathname.startsWith(href)
  }

  return (
    <div className="game-container">

      {/* ── Cabecera del juego ── */}
      <div 
        className="game-header"
        style={{
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          ...(isFocusActive ? {
            height: 0,
            overflow: 'hidden',
            padding: 0,
            margin: 0,
            opacity: 0,
            borderBottomWidth: 0,
            pointerEvents: 'none'
          } : {})
        }}
      >
        {/* Eyebrow */}
        <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
          {t('monitored_game').charAt(0).toUpperCase() + t('monitored_game').slice(1)}
        </p>

        {/* Nombre + estado */}
        <div className="game-title-row">
          {game ? (
            <h1 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
              {game.name}
            </h1>
          ) : (
            <div className="skeleton" style={{ height: 34, width: 200 }} />
          )}

          {game && (
            <div className="status-row">
              {/* Estado activo */}
              <span className="status-label" style={{ color: game.active ? 'var(--color-success)' : 'var(--color-muted-soft)' }}>
                {game.active ? t('active_monitoring') : t('paused')}
              </span>

              {/* Fuentes */}
              <div className="source-icons">
                {game.steam_enabled && (
                  <span title="Steam" style={{ color: '#1a9fff', opacity: 0.9 }}><IconSteam /></span>
                )}
                {game.reddit_enabled && (
                  <span title="Reddit" style={{ color: '#e05a1a', opacity: 0.9 }}><IconReddit /></span>
                )}
                {game.discord_enabled && (
                  <span title="Discord" style={{ color: '#5865f2', opacity: 0.9 }}><IconDiscord /></span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Tabs ── */}
      <div 
        className="tab-list"
        style={{
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          ...(isFocusActive ? {
            height: 0,
            overflow: 'hidden',
            padding: 0,
            margin: 0,
            opacity: 0,
            borderBottomWidth: 0,
            pointerEvents: 'none'
          } : {})
        }}
      >
        {tabs.map(tab => (
          <Tab
            key={tab.key}
            label={tab.label}
            href={tab.href(gameId)}
            icon={tab.icon}
            active={isActive(tab)}
            badge={tab.badge}
          />
        ))}
      </div>

      {/* ── Contenido de la ruta activa ── */}
      {children}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
      `}</style>
    </div>
  )
}

function Tab({
  label, href, icon, active, badge,
}: { label: string; href: string; icon: React.ReactNode; active: boolean; badge?: number }) {
  return (
    <Link
      href={href}
      className={`tab-item ${active ? 'active' : ''}`}
    >
      <span style={{ opacity: active ? 1 : 0.7, display: 'inline-flex', alignItems: 'center' }}>{icon}</span>
      {label}
      {badge != null && badge > 0 && (
        <span className="tab-badge">
          {badge}
        </span>
      )}
    </Link>
  )
}
