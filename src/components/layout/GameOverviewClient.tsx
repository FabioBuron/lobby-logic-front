'use client'

import { useState, useMemo } from 'react'
import { useQuery, usePaginatedQuery } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { es, enUS } from 'date-fns/locale'
import { translateLabel, ANALYTIC_LABELS, labelColor, HUMAN_LABEL_NORMALIZE } from '@/lib/labels'
import { useTranslation } from '@/lib/i18n/LocalizationContext'

// ─── Constantes ───────────────────────────────────────────────────────────────

type Label = typeof ANALYTIC_LABELS[number]

const SOURCE_LABELS: Record<string, string> = {
  discord: 'Discord',
  steam:   'Steam',
  reddit:  'Reddit',
}

const PERIOD_OPTIONS = [
  { label: '24h', ms: 24 * 60 * 60 * 1000 },
  { label: '7d',  ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '30d', ms: 30 * 24 * 60 * 60 * 1000 },
]

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconArrow({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function PeriodSelector({
  value, onChange,
}: { value: number; onChange: (ms: number) => void }) {
  return (
    <div style={{
      display: 'flex',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-md)',
      overflow: 'hidden',
    }}>
      {PERIOD_OPTIONS.map(opt => (
        <button
          key={opt.label}
          onClick={() => onChange(opt.ms)}
          className="period-btn"
          style={{
            padding: '5px 12px',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.8px',
            border: 'none',
            cursor: 'pointer',
            backgroundColor: value === opt.ms ? 'var(--color-primary)' : 'transparent',
            color: value === opt.ms ? '#ffffff' : 'var(--color-muted)',
            transition: 'background-color var(--transition-fast), color var(--transition-fast)',
          }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function KpiCard({
  label, value, sub, highlight, dark, color,
}: {
  label: string
  value: string | React.ReactNode
  sub?: string
  highlight?: boolean
  dark?: boolean
  color?: string
}) {
  return (
    <div style={{
      backgroundColor: color ? `${color}0D` : dark ? 'var(--color-surface-dark)' : 'var(--color-surface-card)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      padding: 'var(--space-lg)',
      display: 'flex',
      flexDirection: 'column',
      gap: 'var(--space-sm)',
    }}>
      <p className="text-eyebrow" style={{
        color: dark ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
        fontSize: 10,
      }}>
        {label}
      </p>
      <div className="text-display-sm" style={{
        color: highlight
          ? 'var(--color-warning-text)'
          : dark
            ? 'var(--color-on-dark)'
            : 'var(--color-ink)',
        fontFamily: 'var(--font-mono)',
        fontWeight: 600,
        fontSize: 28,
      }}>
        {value}
      </div>
      {sub && (
        <p className="text-eyebrow" style={{
          color: dark ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
          fontSize: 10,
        }}>
          {sub}
        </p>
      )}
    </div>
  )
}

function SkeletonKpi() {
  return (
    <div style={{
      backgroundColor: 'var(--color-surface-card)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      padding: 'var(--space-lg)',
      display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)',
    }}>
      <div className="skeleton" style={{ height: 12, width: 80 }} />
      <div className="skeleton" style={{ height: 32, width: 100 }} />
      <div className="skeleton" style={{ height: 10, width: 60 }} />
    </div>
  )
}

// ─── Tooltip custom para Recharts ─────────────────────────────────────────────

function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div style={{
      backgroundColor: 'var(--color-surface-dark)',
      border: '1px solid var(--color-surface-dark-elevated)',
      borderRadius: 'var(--rounded-md)',
      padding: '8px 12px',
    }}>
      <p className="text-eyebrow" style={{ color: 'var(--color-on-dark-soft)', fontSize: 10, marginBottom: 3 }}>
        {d.label}
      </p>
      <p style={{
        fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700,
        color: 'var(--color-on-dark)',
      }}>
        {d.count} <span style={{ fontSize: 12, color: 'var(--color-on-dark-soft)' }}>chunks</span>
      </p>
      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: d.color, marginTop: 2 }}>
        {d.pct}%
      </p>
    </div>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function GameOverviewClient() {
  const params = useParams()
  const { push } = useRouter()
  const gameId = params.gameId as string
  const { t, language } = useTranslation()

  const [periodMs, setPeriodMs] = useState(7 * 24 * 60 * 60 * 1000)

  const { isLoaded, isSignedIn } = useAuth()

  // Queries
  const games   = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game    = games?.find((g: any) => g._id === gameId)
  const sinceMs = useMemo(() => {
    const HOUR = 3600 * 1000
    return Math.floor((Date.now() - periodMs) / HOUR) * HOUR
  }, [periodMs])

  const stats = useQuery(
    api.messages.messageStats,
    game ? { game_id: game.numeric_id, since_ms: sinceMs } : 'skip'
  )

  const { results: recentMessageResults, status: recentStatus } = usePaginatedQuery(
    api.messages.listMessages,
    game ? { game_id: game.numeric_id, since_ms: sinceMs } : 'skip',
    { initialNumItems: 10 }
  )
  const recentMessages = recentStatus === 'LoadingFirstPage'
  ? undefined
  : { items: recentMessageResults ?? [] }

  const alerts = useQuery(
    api.alerts.listAlerts,
    game ? { game_id: game.numeric_id } : 'skip'
  )

  const rawLabelData = useQuery(
    api.messages.labelStats,
    game ? { game_id: game.numeric_id, since_ms: sinceMs } : 'skip'
  )

  const labelData = useMemo(() => {
    if (!rawLabelData) return []
    
    const countsMap = new Map<string, number>()
    for (const d of rawLabelData) {
      const canonical = HUMAN_LABEL_NORMALIZE[d.label] ?? d.label
      countsMap.set(canonical, (countsMap.get(canonical) ?? 0) + d.count)
    }

    const totalCount = Array.from(countsMap.values()).reduce((a, b) => a + b, 0)

    return ANALYTIC_LABELS.map(canonical => {
      const count = countsMap.get(canonical) ?? 0
      const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0
      const translated = translateLabel(canonical, language)
      return {
        label: translated,
        count,
        pct,
        color: labelColor(canonical)
      }
    })
  }, [rawLabelData, language])

  const isLoading = !stats

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>

      {/* ── Selector de período ── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <PeriodSelector value={periodMs} onChange={setPeriodMs} />
      </div>

      {/* ── KPIs ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: 'var(--space-md)',
      }}>
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => <SkeletonKpi key={'skel-' + i} />)
        ) : (
          <>
            <KpiCard
              label={`${t('messages')} · ${PERIOD_OPTIONS.find(p => p.ms === periodMs)?.label}`}
              value={stats!.total.toLocaleString(language)}
              sub={t('total_period')}
            />
            <KpiCard
              label="Discord"
              value={stats!.by_source.discord.toLocaleString(language)}
              sub={t('discord_messages')}
              color="#5865f2"
            />
            <KpiCard
              label="Steam"
              value={stats!.by_source.steam.toLocaleString(language)}
              sub={t('steam_reviews')}
              color="#1a9fff"
            />
            <KpiCard
              label="Reddit"
              value={stats!.by_source.reddit.toLocaleString(language)}
              sub={t('reddit_posts')}
              color="#e05a1a"
            />
            <KpiCard
              label={t('pending_review')}
              value={stats!.low_confidence.toLocaleString(language)}
              sub={t('label_stat')}
              highlight={stats!.low_confidence > 0}
            />
          </>
        )}
      </div>

      {/* ── Fila: gráfico + feed reciente ── */}
      <div 
        className="overview-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 380px',
          gap: 'var(--space-lg)',
          alignItems: 'start',
        }}
      >

        {/* Gráfico de etiquetas */}
        <div style={{
          backgroundColor: 'var(--color-canvas)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: 'var(--space-md) var(--space-lg)',
            borderBottom: '1px solid var(--color-hairline)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <p className="text-eyebrow" style={{ color: 'var(--color-primary)' }}>
              {t('distribution')}
            </p>
            <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
              {t('chunks_period')}
            </p>
          </div>

          <div style={{ padding: 'var(--space-lg)' }}>
            {!recentMessages ? (
              <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="skeleton" style={{ height: '100%', width: '100%', borderRadius: 'var(--rounded-md)' }} />
              </div>
            ) : labelData.length === 0 ? (
              <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span className="text-body-sm" style={{ color: 'var(--color-muted)' }}>{t('no_distribution_data')}</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                {labelData.map(entry => (
                  <div key={entry.label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                    <div style={{ width: 90, textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--color-body)', fontWeight: 600 }}>
                      {entry.label}
                    </div>
                    <div style={{ flex: 1, height: 24, backgroundColor: 'var(--color-hairline-soft)', borderRadius: 'var(--rounded-sm)', overflow: 'hidden' }}>
                      <div style={{
                        width: `${entry.pct}%`,
                        backgroundColor: entry.color,
                        opacity: 0.85,
                        height: '100%',
                        transition: 'width 0.5s ease-out'
                      }} />
                    </div>
                    <div style={{ width: 40, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--color-muted)', textAlign: 'right' }}>
                      {entry.count}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Feed reciente */}
        <div style={{
          backgroundColor: 'var(--color-surface-dark)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {/* Header */}
          <div style={{
            padding: 'var(--space-md) var(--space-lg)',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <p className="text-eyebrow" style={{ color: 'var(--color-primary)' }}>
              {t('recent_activity')}
            </p>
          </div>

          {/* Lista */}
          <div style={{ flex: 1, overflowY: 'auto', maxHeight: 320 }}>
            {!recentMessages ? (
              <div style={{ padding: 'var(--space-lg)' }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ marginBottom: 'var(--space-md)' }}>
                    <div className="skeleton" style={{ height: 12, width: '70%', marginBottom: 6 }} />
                    <div className="skeleton" style={{ height: 10, width: '45%' }} />
                  </div>
                ))}
              </div>
            ) : recentMessages.items.length === 0 ? (
              <div style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
                <p className="text-body-sm" style={{ color: 'var(--color-on-dark-soft)' }}>
                  {t('no_messages_period')}
                </p>
              </div>
            ) : (
              recentMessages.items.map(msg => {
                const color = msg.source_type === 'discord' ? '#5865f2'
                            : msg.source_type === 'steam'   ? '#1a9fff'
                            : '#e05a1a'
                return (
                  <div
                    key={msg._id}
                    style={{
                      padding: 'var(--space-sm) var(--space-lg)',
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      borderLeft: `4px solid ${color}`,
                      backgroundColor: `${color}08`,
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.backgroundColor = `${color}15`
                      e.currentTarget.style.paddingLeft = 'calc(var(--space-lg) + 2px)'
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.backgroundColor = `${color}08`
                      e.currentTarget.style.paddingLeft = 'var(--space-lg)'
                    }}
                    onClick={() => push(`/games/${gameId}/feed?messageId=${msg._id}`)}
                  >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <span className="text-eyebrow" style={{
                      color: msg.source_type === 'discord' ? '#5865f2'
                           : msg.source_type === 'steam'   ? '#1a9fff'
                           : '#e05a1a',
                      fontSize: 10,
                    }}>
                      {SOURCE_LABELS[msg.source_type] ?? msg.source_type}
                    </span>
                    <span className="text-eyebrow" style={{ color: 'var(--color-on-dark-soft)', fontSize: 10 }}>
                      {formatDistanceToNow(new Date(msg.timestamp * 1000), { addSuffix: true, locale: language === 'en' ? enUS : es })}
                    </span>
                  </div>
                  <p style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: 12,
                    color: 'var(--color-on-dark)',
                    lineHeight: 1.4,
                    overflow: 'hidden',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                  }}>
                    {msg.text}
                  </p>
                  {msg.low_confidence && (
                    <span className="badge badge-warning" style={{ marginTop: 4, fontSize: 9 }}>
                      {t('pending_review')}
                    </span>
                  )}
                </div>
              )
            })
            )}
          </div>

          {/* Footer */}
          <div style={{
            padding: 'var(--space-sm) var(--space-lg)',
            borderTop: '1px solid rgba(255,255,255,0.06)',
          }}>
            <Link
              href={`/games/${gameId}/feed`}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600,
                textTransform: 'uppercase', letterSpacing: '0.8px',
                color: 'var(--color-primary)', textDecoration: 'none',
              }}
            >
              {t('view_all_messages')} <IconArrow />
            </Link>
          </div>
        </div>
      </div>

      {/* ── Alertas activas ── */}
      {alerts !== undefined && (
        <div style={{
          backgroundColor: 'var(--color-canvas)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          overflow: 'hidden',
        }}>
          <div style={{
            padding: 'var(--space-md) var(--space-lg)',
            borderBottom: '1px solid var(--color-hairline)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <p className="text-eyebrow" style={{ color: 'var(--color-primary)' }}>
              {t('active_alerts')}
            </p>
            <Link
              href={`/games/${gameId}/alerts`}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
                textTransform: 'uppercase', letterSpacing: '0.8px',
                color: 'var(--color-primary)', textDecoration: 'none',
              }}
            >
              {t('view_all')} <IconArrow size={10} />
            </Link>
          </div>

          {alerts.length === 0 ? (
            <div style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {t('no_alerts_config')}{' '}
                <Link href={`/games/${gameId}/alerts`} style={{ color: 'var(--color-primary)' }}>
                  {t('create_first_alert')}
                </Link>
              </p>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 1,
              backgroundColor: 'var(--color-hairline-soft)',
            }}>
              {alerts.slice(0, 6).map((alert: any) => (
                <div
                  key={alert._id}
                  style={{
                    backgroundColor: 'var(--color-canvas)',
                    padding: 'var(--space-md) var(--space-lg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-sm)',
                  }}
                >
                  <div style={{
                    width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
                    backgroundColor: alert.active ? 'var(--color-success)' : 'var(--color-muted-soft)',
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="text-label-sm" style={{
                      color: 'var(--color-body-strong)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {alert.name}
                    </p>
                    <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, marginTop: 2 }}>
                      {alert.type === 'semantic' ? t('semantic') : t('volume')}
                      {alert.type === 'volume' && alert.label && ` · ${alert.label}`}
                    </p>
                  </div>
                  <span className={`badge ${alert.active ? 'badge-success' : ''}`}
                    style={!alert.active ? { color: 'var(--color-muted)', backgroundColor: 'var(--color-surface-soft)', borderColor: 'var(--color-hairline)' } : {}}
                  >
                    {alert.active ? 'On' : 'Off'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
        @media (max-width: 900px) {
          .overview-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  )
}
