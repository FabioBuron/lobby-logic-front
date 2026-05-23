'use client'

import { useQuery, useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { motion, AnimatePresence } from 'framer-motion'
import { useState } from 'react'

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSteam({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M7 0a7 7 0 0 0-7 7 7 7 0 0 0 .08 1.04l3.76 1.55a1.97 1.97 0 0 1 1.11-.34l1.67-2.42v-.03A2.63 2.63 0 1 1 9.25 9.3l-2.37 1.7c0 .04 0 .09.01.13a1.97 1.97 0 1 1-3.92-.22L.56 9.42A7 7 0 1 0 7 0Zm-3.25 9.6 1.03.42a1.48 1.48 0 1 0 .8-1.46l-1.06-.44a1.48 1.48 0 0 0-.77 1.48Zm5.88-3.23a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z"/>
    </svg>
  )
}

function IconReddit({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M14 7a2 2 0 0 0-2-2 2 2 0 0 0-1.35.52C9.6 5 8.53 4.77 7.35 4.7l.6-2.82 1.94.41A1.2 1.2 0 1 0 11.1 1a1.2 1.2 0 0 0-1.15.87L7.7 1.44a.2.2 0 0 0-.24.15l-.68 3.14c-1.2.06-2.29.28-3.33.8A2 2 0 0 0 0 7a2 2 0 0 0 1.05 1.76A3.6 3.6 0 0 0 1 9.25C1 11.32 3.69 13 7 13s6-1.68 6-3.75a3.6 3.6 0 0 0-.05-.49A2 2 0 0 0 14 7ZM4.25 8.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0ZM8.75 11a3.35 3.35 0 0 1-3.5 0 .25.25 0 1 1 .26-.43 2.86 2.86 0 0 0 2.98 0 .25.25 0 1 1 .26.43Zm-.5-1.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z"/>
    </svg>
  )
}

function IconDiscord({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M11.86 2.4A11.54 11.54 0 0 0 9.01 1.5a.04.04 0 0 0-.05.02 8.06 8.06 0 0 0-.35.73 10.65 10.65 0 0 0-3.22 0 7.43 7.43 0 0 0-.36-.73.04.04 0 0 0-.05-.02A11.5 11.5 0 0 0 2.14 2.4a.04.04 0 0 0-.02.02C.31 5.1-.18 7.7.06 10.28a.05.05 0 0 0 .02.03 11.6 11.6 0 0 0 3.5 1.77.05.05 0 0 0 .05-.02c.27-.37.51-.76.72-1.17a.04.04 0 0 0-.02-.06 7.64 7.64 0 0 1-1.1-.52.04.04 0 0 1 0-.07l.22-.17a.04.04 0 0 1 .05 0c2.3 1.05 4.8 1.05 7.07 0a.04.04 0 0 1 .05 0l.22.17a.04.04 0 0 1 0 .07 7.2 7.2 0 0 1-1.1.52.04.04 0 0 0-.02.06c.21.41.46.8.72 1.17a.05.05 0 0 0 .05.02 11.55 11.55 0 0 0 3.5-1.77.05.05 0 0 0 .03-.03c.29-2.99-.49-5.58-2.06-7.86a.04.04 0 0 0-.02-.02ZM4.68 8.73c-.69 0-1.26-.64-1.26-1.42s.56-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Zm4.66 0c-.7 0-1.26-.64-1.26-1.42s.55-1.42 1.26-1.42c.7 0 1.27.64 1.26 1.42 0 .78-.56 1.42-1.26 1.42Z"/>
    </svg>
  )
}

function IconPlus({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

function IconArrow({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M3 7h8M8 4l3 3-3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

type Game = {
  _id: string
  _creationTime: number
  name: string
  slug: string
  numeric_id: number
  active: boolean
  steam_enabled: boolean
  steam_app_ids?: number[]
  reddit_enabled: boolean
  reddit_subreddits?: string[]
  discord_enabled: boolean
  created_at: number
  updated_at: number
}

// ─── Componentes ──────────────────────────────────────────────────────────────

function SourcePill({
  icon, label, active,
}: { icon: React.ReactNode; label: string; active: boolean }) {
  if (!active) return null
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 4,
      fontFamily: 'var(--font-mono)',
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: '0.8px',
      textTransform: 'uppercase',
      padding: '2px 7px',
      borderRadius: 'var(--rounded-sm)',
      border: '1px solid var(--color-hairline)',
      color: 'var(--color-muted)',
      backgroundColor: 'var(--color-canvas)',
    }}>
      {icon}
      {label}
    </span>
  )
}

function MetricCell({
  label, value, loading, highlight,
}: { label: string; value: string; loading?: boolean; highlight?: boolean }) {
  return (
    <div style={{
      backgroundColor: 'var(--color-canvas)',
      border: '1px solid var(--color-hairline-soft)',
      borderRadius: 'var(--rounded-md)',
      padding: 'var(--space-sm)',
    }}>
      <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12, marginBottom: 4 }}>
        {label}
      </p>
      {loading ? (
        <div className="skeleton" style={{ height: 22, width: 48 }} />
      ) : (
        <p className="text-title-md" style={{
          color: highlight ? 'var(--color-warning)' : 'var(--color-ink)',
          fontFamily: 'var(--font-mono)',
          fontWeight: 600,
        }}>
          {value}
        </p>
      )}
    </div>
  )
}

function GameCard({ game, gameStats }: { game: Game; gameStats?: any }) {
  const { t, language } = useTranslation()

  const lastActivity = game.updated_at
    ? formatDistanceToNow(new Date(game.updated_at), { 
        addSuffix: true, 
        locale: language === 'en' ? undefined : es 
      })
    : '—'

  const pendingReview = gameStats?.low_confidence_count ?? 0
  const totalMessages = gameStats?.messages_7d_count ?? 0

  return (
    <Link
      href={`/games/${game._id}`}
      className="game-card"
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-sm)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2
            className="text-title-md"
            style={{
              color: 'var(--color-ink)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {game.name}
          </h2>
          <p className="text-section-ribbon" style={{ color: 'var(--color-muted)', marginTop: 3 }}>
            {game.slug}
          </p>
        </div>

        {/* Estado activo/pausado */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          flexShrink: 0,
        }}>
          <div style={{
            width: 6, height: 6, borderRadius: '50%',
            backgroundColor: game.active ? 'var(--color-success)' : 'var(--color-muted-soft)',
            flexShrink: 0,
          }} />
          <span className="text-eyebrow" style={{
            fontSize: 12,
            color: game.active ? 'var(--color-success)' : 'var(--color-muted-soft)',
          }}>
            {game.active ? t('active') : t('paused')}
          </span>
        </div>
      </div>

      {/* Métricas */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 'var(--space-xs)',
      }}>
        <MetricCell
          label={t('messages_7d')}
          value={gameStats ? totalMessages.toLocaleString(language === 'en' ? 'en-US' : 'es-ES') : '—'}
          loading={!gameStats}
        />
        <MetricCell
          label={t('pending_review')}
          value={gameStats ? String(pendingReview) : '—'}
          loading={!gameStats}
          highlight={pendingReview > 0}
        />
      </div>

      {/* Fuentes activas */}
      <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
        <SourcePill icon={<IconSteam />} label="Steam" active={game.steam_enabled} />
        <SourcePill icon={<IconReddit />} label="Reddit" active={game.reddit_enabled} />
        <SourcePill icon={<IconDiscord />} label="Discord" active={game.discord_enabled} />
        {!game.steam_enabled && !game.reddit_enabled && !game.discord_enabled && (
          <span className="text-eyebrow" style={{ color: 'var(--color-muted-soft)', fontSize: 12 }}>
            {t('no_active_sources')}
          </span>
        )}
      </div>

      {/* Footer */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTop: '1px solid var(--color-hairline-soft)',
        paddingTop: 'var(--space-sm)',
        marginTop: 'auto',
      }}>
        <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
          {t('last_updated')} {lastActivity}
        </span>
        <span style={{ color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: 3 }}>
          <span className="text-eyebrow" style={{ fontSize: 12 }}>{t('view')}</span>
          <IconArrow size={12} />
        </span>
      </div>

      {/* Badge de pendientes — solo si hay */}
      {pendingReview > 0 && (
        <div className="game-card-badge">
          {pendingReview}
        </div>
      )}
    </Link>
  )
}

function EmptyState() {
  const { t } = useTranslation()
  const setupDemo = useMutation(api.seed.seedMockData)
  const [loading, setLoading] = useState(false)

  const handleSetupDemo = async () => {
    setLoading(true)
    try {
      await setupDemo({})
    } catch (error) {
      console.error('Error seeding demo data:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      gridColumn: '1 / -1',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'var(--space-section)',
      backgroundColor: 'var(--color-surface-soft)',
      border: '1px dashed var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      textAlign: 'center',
      gap: 'var(--space-md)',
    }}>
      {/* Ilustración mínima */}
      <div style={{
        width: 48, height: 48,
        backgroundColor: 'var(--color-surface-card)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--color-muted-soft)',
      }}>
        <IconPlus size={20} />
      </div>
      <div>
        <p className="text-title-sm" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)' }}>
          {t('no_monitored_games')}
        </p>
        <p className="text-body-sm" style={{ color: 'var(--color-muted)', maxWidth: 340 }}>
          {t('add_first_game')}
        </p>
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link href="/games/new" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          <IconPlus size={14} />
          {t('add_game')}
        </Link>
        <button 
          onClick={handleSetupDemo} 
          disabled={loading}
          className="btn btn-ghost" 
          style={{ 
            color: 'var(--color-muted)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          {loading ? t('generating') : t('generate_demo')}
        </button>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div style={{
      backgroundColor: 'var(--color-surface-card)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      padding: 'var(--space-lg)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-md)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
          <div className="skeleton" style={{ height: 20, width: '60%' }} />
          <div className="skeleton" style={{ height: 12, width: '35%' }} />
        </div>
        <div className="skeleton" style={{ height: 16, width: 50, borderRadius: 8 }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-xs)' }}>
        <div className="skeleton" style={{ height: 56, borderRadius: 'var(--rounded-md)' }} />
        <div className="skeleton" style={{ height: 56, borderRadius: 'var(--rounded-md)' }} />
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
        <div className="skeleton" style={{ height: 22, width: 60, borderRadius: 2 }} />
        <div className="skeleton" style={{ height: 22, width: 60, borderRadius: 2 }} />
      </div>
    </div>
  )
}

import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { useAuth } from '@clerk/nextjs'

export interface DashboardPageClientProps {
  initialGames?: Game[]
  userName?: string | null
}

export default function DashboardPageClient({ initialGames, userName }: DashboardPageClientProps) {
  const { t } = useTranslation()
  const { isLoaded, isSignedIn } = useAuth()
  
  const gamesQuery = useQuery(
    api.games.listGames,
    isLoaded && isSignedIn ? {} : 'skip'
  )
  
  const dashboardStats = useQuery(
    api.games.dashboardStats,
    isLoaded && isSignedIn ? {} : 'skip'
  )
  
  const setupDemo = useMutation(api.seed.seedMockData)
  const [demoLoading, setDemoLoading] = useState(false)
  
  const isLoading = gamesQuery === undefined && !initialGames
  const games = gamesQuery ?? initialGames

  const handleSetupDemo = async () => {
    setDemoLoading(true)
    try {
      await setupDemo({})
    } catch (error) {
      console.error('Error seeding demo data:', error)
    } finally {
      setDemoLoading(false)
    }
  }

  const greeting = userName ? `${t('greeting')}, ${userName}` : t('dashboard')

  return (
    <div className="dashboard-container">

      {/* Header de página */}
      <div className="dashboard-header">
        <div>
          <p suppressHydrationWarning className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
            {new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="text-display-md" style={{ color: 'var(--color-ink)' }}>
            {greeting}
          </h1>
          {!isLoading && games && games.length > 0 && (
            <p className="text-body-sm" style={{ color: 'var(--color-muted)', marginTop: 'var(--space-xs)' }}>
              {games.length} {games.length === 1 ? 'juego monitorizado' : 'juegos monitorizados'} ·{' '}
              {games.filter((g: any) => g.active).length} activos
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          <button 
            onClick={handleSetupDemo}
            disabled={demoLoading}
            className="btn btn-ghost"
            style={{ 
              border: '1px solid var(--color-hairline)',
              color: 'var(--color-muted)',
            }}
          >
            {demoLoading ? 'Generando...' : 'Demo Data'}
          </button>
          <Link href="/games/new" className="btn btn-primary" style={{ textDecoration: 'none', flexShrink: 0 }}>
            <IconPlus size={14} />
            Añadir juego
          </Link>
        </div>
      </div>

      {/* Grid de tarjetas */}
      <motion.div 
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0 },
          show: {
            opacity: 1,
            transition: {
              staggerChildren: 0.08
            }
          }
        }}
        className="dashboard-grid"
      >
        {isLoading ? (
          // Skeletons mientras carga
          Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={'skel-' + i} />)
        ) : games && games.length > 0 ? (
          games.map((game: any) => (
            <motion.div 
              key={game._id} 
              variants={{
                hidden: { opacity: 0, y: 15 },
                show: { opacity: 1, y: 0 }
              }}
              style={{ position: 'relative' }}
            >
              <GameCard game={game as any} gameStats={dashboardStats?.[game.numeric_id]} />
            </motion.div>
          ))
        ) : (
          <EmptyState />
        )}
      </motion.div>

      {/* Indicador de actualización en tiempo real */}
      {!isLoading && games && games.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-xs)',
          marginTop: 'var(--space-xl)',
          justifyContent: 'flex-end',
        }}>
          <div style={{
            width: 5, height: 5, borderRadius: '50%',
            backgroundColor: 'var(--color-success)',
            animation: 'pulse 2s ease infinite',
          }} />
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
            Datos en tiempo real · WebSocket activo
          </span>
        </div>
      )}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
        @media (max-width: 600px) {
          .dashboard-header {
            flex-direction: column;
            align-items: flex-start !important;
            gap: var(--space-lg) !important;
          }
          .dashboard-header > div:last-child {
            width: 100%;
            display: grid !important;
            grid-template-columns: 1fr 1fr;
          }
        }
      `}</style>
    </div>
  )
}
