'use client'

import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { useParams, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@clerk/nextjs'
import { useTranslation } from '@/lib/i18n/LocalizationContext'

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

function IconSteam({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M7 0a7 7 0 0 0-7 7 7 7 0 0 0 .08 1.04l3.76 1.55a1.97 1.97 0 0 1 1.11-.34l1.67-2.42v-.03A2.63 2.63 0 1 1 9.25 9.3l-2.37 1.7c0 .04 0 .09.01.13a1.97 1.97 0 1 1-3.92-.22L.56 9.42A7 7 0 1 0 7 0Z" />
    </svg>
  )
}

function IconReddit({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M14 7a2 2 0 0 0-2-2 2 2 0 0 0-1.35.52C9.6 5 8.53 4.77 7.35 4.7l.6-2.82 1.94.41A1.2 1.2 0 1 0 11.1 1a1.2 1.2 0 0 0-1.15.87L7.7 1.44a.2.2 0 0 0-.24.15l-.68 3.14c-1.2.06-2.29.28-3.33.8A2 2 0 0 0 0 7a2 2 0 0 0 1.05 1.76A3.6 3.6 0 0 0 1 9.25C1 11.32 3.69 13 7 13s6-1.68 6-3.75a3.6 3.6 0 0 0-.05-.49A2 2 0 0 0 14 7ZM4.68 8.73c-.69 0-1.26-.64-1.26-1.42s.56-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Zm4.66 0c-.7 0-1.26-.64-1.26-1.42s.55-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Z" />
    </svg>
  )
}

function IconDiscord({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M11.86 2.4A11.54 11.54 0 0 0 9.01 1.5a.04.04 0 0 0-.05.02 8.06 8.06 0 0 0-.35.73 10.65 10.65 0 0 0-3.22 0 7.43 7.43 0 0 0-.36-.73.04.04 0 0 0-.05-.02A11.5 11.5 0 0 0 2.14 2.4a.04.04 0 0 0-.02.02C.31 5.1-.18 7.7.06 10.28a.05.05 0 0 0 .02.03 11.6 11.6 0 0 0 3.5 1.77.05.05 0 0 0 .05-.02c.27-.37.51-.76.72-1.17a.04.04 0 0 0-.02-.06 7.64 7.64 0 0 1-1.1-.52.04.04 0 0 1 0-.07l.22-.17a.04.04 0 0 1 .05 0c2.3 1.05 4.8 1.05 7.07 0a.04.04 0 0 1 .05 0l.22.17a.04.04 0 0 1 0 .07 7.2 7.2 0 0 1-1.1.52.04.04 0 0 0-.02.06c.21.41.46.8.72 1.17a.05.05 0 0 0 .05.02 11.55 11.55 0 0 0 3.5-1.77.05.05 0 0 0 .03-.03c.29-2.99-.49-5.58-2.06-7.86Z" />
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
  const { t } = useTranslation()

  const { isLoaded, isSignedIn } = useAuth()
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find(g => g._id === gameId)
  const gameNumericId = game?.numeric_id

  const lowConfBadge = useQuery(
    api.messages.lowConfidenceBadge,
    gameNumericId != null ? { game_id: gameNumericId } : 'skip',
  )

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
      <div className="game-header">
        {/* Eyebrow */}
        <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
          Juego monitorizado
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
                <span className="status-dot" style={{
                  backgroundColor: game.active ? 'var(--color-success)' : 'var(--color-muted-soft)',
                  animation: game.active ? 'pulse 2s ease infinite' : 'none',
                }} />
                {game.active ? 'Monitorización activa' : 'Pausado'}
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
      <div className="tab-list">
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
