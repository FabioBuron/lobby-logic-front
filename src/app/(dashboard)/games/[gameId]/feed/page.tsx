'use client'

import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useQuery, usePaginatedQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams, useRouter, useSearchParams, usePathname } from 'next/navigation'
import { HighlightedText } from '@/components/HighlightedText'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { motion, AnimatePresence } from 'framer-motion'
import { Maximize2, Minimize2, Trash2 } from 'lucide-react'
import { translateLabel, ANALYTIC_LABELS, labelColor, LABEL_COLORS } from '@/lib/labels'
import { IconSteam, IconDiscord, IconReddit } from '@/components/ui/Icons'

import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { enUS, es as esLocale } from 'date-fns/locale'

// ─── Constantes ───────────────────────────────────────────────────────────────

type Label = typeof ANALYTIC_LABELS[number]

const SOURCES = ['steam', 'reddit', 'discord'] as const
type Source = typeof SOURCES[number]

const SOURCE_COLORS: Record<Source, string> = {
  discord: '#5865f2',
  steam: '#1a9fff',
  reddit: '#e05a1a',
}

const PERIOD_OPTIONS = [
  { label: 'Hoy', ms: 24 * 60 * 60 * 1000 },
  { label: '7d', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '30d', ms: 30 * 24 * 60 * 60 * 1000 },
  { label: 'Todo', ms: 0 },
]

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconChevron({ open }: { open: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none"
      style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 150ms ease' }}>
      <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}



function IconThumbUp({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
    </svg>
  )
}

function IconThumbDown({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3" />
    </svg>
  )
}

// ─── Filter toggle pill ───────────────────────────────────────────────────────

function FilterPill({
  label, active, color, onClick, icon,
}: { label: string; active: boolean; color?: string; onClick: () => void; icon?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 12px',
        fontFamily: 'var(--font-mono)',
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: '0.8px',
        textTransform: 'uppercase',
        border: '1px solid',
        borderColor: active ? (color ?? 'var(--color-primary)') : 'var(--color-hairline)',
        borderRadius: 'var(--rounded-sm)',
        backgroundColor: active
          ? color
            ? `${color}18`
            : 'rgba(204,120,92,0.1)'
          : 'transparent',
        color: active ? (color ?? 'var(--color-primary)') : 'var(--color-muted)',
        cursor: 'pointer',
        transition: 'background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast), opacity var(--transition-fast)',
      }}
    >
      {icon}
      {label}
    </button>
  )
}

// ─── Confidence bar ───────────────────────────────────────────────────────────

function ConfidenceBar({ label, score }: { label: string; score: number }) {
  const { language } = useTranslation()
  const pct = Math.round(score * 100)
  const translatedLabel = translateLabel(label, language)
  const color = labelColor(label)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 4 }}>
      <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12, width: 100, flexShrink: 0 }}>
        {translatedLabel}
      </span>
      <div style={{
        flex: 1, height: 4,
        backgroundColor: 'var(--color-hairline)',
        borderRadius: 2,
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          backgroundColor: color,
          borderRadius: 2,
          transition: 'width 300ms ease',
        }} />
      </div>
      <span className="text-eyebrow" style={{
        color: pct >= 80 ? color : 'var(--color-muted)',
        fontSize: 12,
        width: 32,
        textAlign: 'right',
        flexShrink: 0,
      }}>
        {pct}%
      </span>
    </div>
  )
}

// ─── Chunk expandido ─────────────────────────────────────────────────────────

function ChunksPanel({ messageId, preloadedChunks }: { messageId: string; preloadedChunks?: any[] }) {
  const { t, language } = useTranslation()
  const fetchedChunks = useQuery(
    api.messages.getChunksForMessage,
    preloadedChunks ? 'skip' : { messageId: messageId as any },
  )
  const chunks = preloadedChunks ?? fetchedChunks

  if (!chunks) {
    return (
      <div style={{ padding: 'var(--space-md)' }}>
        <div className="skeleton" style={{ height: 12, width: '60%', marginBottom: 8 }} />
        <div className="skeleton" style={{ height: 12, width: '80%', marginBottom: 8 }} />
        <div className="skeleton" style={{ height: 12, width: '40%' }} />
      </div>
    )
  }

  if (chunks.length === 0) {
    return (
      <div style={{ padding: 'var(--space-md)' }}>
        <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>{t('no_results')}</p>
      </div>
    )
  }

  return (
    <div style={{ padding: 'var(--space-md)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
      {chunks.map((chunk, i) => (
        <div
          key={chunk._id}
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            border: '1px solid var(--color-hairline-soft)',
            borderRadius: 'var(--rounded-md)',
            padding: 'var(--space-sm) var(--space-md)',
          }}
        >
          {/* Index + labels */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-sm)', marginBottom: 'var(--space-xs)' }}>
            <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0, marginTop: 3 }}>
              #{String(i + 1).padStart(2, '0')}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, flex: 1 }}>
              {chunk.labels.map((l: string) => {
                const tl = translateLabel(l, language)
                return (
                  <span key={l} className={`badge badge-${l.toLowerCase()}`} style={{ fontSize: 12 }}>
                    {translateLabel(l, language)}
                  </span>
                )
              })}
              {chunk.cache_hit && (
                <span className="badge" style={{ fontSize: 12, color: 'var(--color-muted)', backgroundColor: 'var(--color-surface-card)', borderColor: 'var(--color-hairline)' }}>
                  cache
                </span>
              )}
            </div>
          </div>

          {/* Texto del chunk */}
          <p className="text-body-md" style={{ color: 'var(--color-body)', lineHeight: 1.6, marginBottom: 'var(--space-sm)' }}>
            {chunk.chunk_text}
          </p>

          {/* Barras de confianza */}
          {Object.entries(chunk.confidence_scores).length > 0 && (
            <div style={{ marginTop: 'var(--space-sm)' }}>
              <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12, marginBottom: 6 }}>
                {t('chunk_analysis')}
              </p>
              {Object.entries(chunk.confidence_scores)
                .filter(([, score]) => typeof score === 'number')
                .sort(([, a], [, b]) => (b as number) - (a as number))
                .map(([label, score]) => (
                  <ConfidenceBar key={label} label={label} score={score as number} />
                ))
              }
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Tarjeta de mensaje ───────────────────────────────────────────────────────

function MessageCard({ msg, gameId, activeLabels, autoExpand = false, lastViewedAt }: { msg: any; gameId: string; activeLabels: string[]; autoExpand?: boolean; lastViewedAt?: number }) {
  const { push, replace } = useRouter()
  const { t, language } = useTranslation()
  const [expanded, setExpanded] = useState(autoExpand)
  const cardRef = useRef<HTMLElement>(null)

  const isNew = lastViewedAt ? msg._creationTime > lastViewedAt : false

  useEffect(() => {
    if (autoExpand && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [autoExpand])

  const sourceIcon = msg.source_type === 'steam'
    ? <IconSteam size={14} />
    : msg.source_type === 'reddit'
      ? <IconReddit size={14} />
      : <IconDiscord size={14} />

  const sourceColor = SOURCE_COLORS[msg.source_type as Source] ?? 'var(--color-muted)'

  return (
    <article ref={cardRef} style={{
      backgroundColor: 'var(--color-message-bg)',
      border: autoExpand ? '1px solid var(--color-primary)' : '1px solid var(--color-hairline)',
      boxShadow: autoExpand ? '0 0 0 2px rgba(204,120,92,0.2)' : 'none',
      borderRadius: 'var(--rounded-lg)',
      overflow: 'hidden',
      transition: 'border-color var(--transition-fast)',
    }}>

      {/* Header de la tarjeta */}
      <div
        onClick={() => setExpanded(v => !v)}
        style={{
          padding: 'var(--space-md) var(--space-lg)',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-sm)',
        }}
        onMouseEnter={e => (e.currentTarget.parentElement!.style.borderColor = 'var(--color-surface-cream-strong)')}
        onMouseLeave={e => (e.currentTarget.parentElement!.style.borderColor = 'var(--color-hairline)')}
      >
        {/* Meta row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            {/* Source badge */}
            <div style={{ position: 'relative', display: 'inline-flex' }}>
              <span 
                title={msg.source_type}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  color: sourceColor, width: 22, height: 22,
                  border: `1px solid ${sourceColor}30`,
                  borderRadius: 'var(--rounded-sm)',
                  backgroundColor: `${sourceColor}10`,
                }}
              >
                {sourceIcon}
              </span>
              {isNew && (
                <span 
                  title="Nuevo mensaje"
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    width: 8,
                    height: 8,
                    backgroundColor: '#1a9fff',
                    borderRadius: '50%',
                    border: '2px solid var(--color-canvas)',
                    boxShadow: '0 0 10px rgba(26,159,255,0.4)',
                  }} 
                />
              )}
            </div>

            {/* Metadatos Discord — muestra channel_name si existe, fallback a channel_id, omitiendo si es un ID numérico tosco */}
            {msg.source_type === 'discord' && 
             (msg.channel_name || msg.channel_id) && 
             !/^\d{15,}$/.test(msg.channel_name || msg.channel_id || '') && (
              <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>
                {(msg.channel_name || msg.channel_id)?.replace(/^#/, '')}
              </span>
            )}

            {/* Metadatos Steam */}
            {msg.source_type === 'steam' && msg.recommended !== undefined && (
              <span 
                className={`badge badge-${msg.recommended ? 'success' : 'error'}`}
                style={{ 
                  fontSize: 10, 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: 4,
                  padding: '2px 10px',
                  textTransform: 'uppercase',
                  fontWeight: 800,
                  letterSpacing: '0.5px',
                  borderRadius: 'var(--rounded-full)',
                  borderWidth: '1.5px',
                  backgroundColor: msg.recommended ? 'rgba(45,122,68,0.12)' : 'rgba(165,57,57,0.1)',
                  color: msg.recommended ? '#2d7a44' : '#a53939',
                  borderColor: msg.recommended ? 'rgba(45,122,68,0.4)' : 'rgba(165,57,57,0.4)',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                }}
              >
                {msg.recommended ? <IconThumbUp size={11} /> : <IconThumbDown size={11} />}
                {msg.recommended ? t('recommended') : t('not_recommended')}
              </span>
            )}

            {/* Metadatos Reddit */}
            {msg.source_type === 'reddit' && msg.reddit_type && (
              <span className="text-eyebrow" style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                {msg.reddit_type === 'post' ? t('reddit_post') : t('reddit_comment')}
              </span>
            )}

            {/* Low confidence */}
            {msg.low_confidence && (
              <span className="badge badge-warning" style={{ fontSize: 12 }}>{t('review')}</span>
            )}

            {/* Etiquetas de chunks */}
            {msg.labels?.map((label: string) => (
              <span key={label} className={`badge badge-${label.toLowerCase().replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u')}`} style={{ fontSize: 12 }}>
                {translateLabel(label as any, language)}
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span suppressHydrationWarning className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
              {formatDistanceToNow(new Date(msg.timestamp * 1000), { addSuffix: true, locale: language === 'en' ? enUS : es })}
            </span>
            <span style={{ color: 'var(--color-muted)' }}>
              <IconChevron open={expanded} />
            </span>
            </div>
            </div>

            {/* Texto del mensaje */}
        <div className="text-body-md" style={{
          overflow: expanded ? 'visible' : 'hidden',
          display: expanded ? 'block' : '-webkit-box',
          WebkitLineClamp: expanded ? undefined : 3,
          WebkitBoxOrient: 'vertical',
          color: 'var(--color-body-strong)',
        }}>
          <HighlightedText 
            messageId={msg._id} 
            fullText={(() => {
              if (msg.context_json) {
                try {
                  const parts = JSON.parse(msg.context_json)
                  if (Array.isArray(parts) && parts.length > 0) {
                    return [...parts, msg.text].join('\n---MSG_SEP---\n')
                  }
                } catch (e) {
                  console.error('Error parsing context_json', e)
                }
              }
              return msg.text
            })()}
            isExpanded={expanded}
            activeLabels={activeLabels}
            preloadedChunks={(msg as any).chunks}
          />
        </div>



        {/* Score Steam */}
        {msg.source_type === 'steam' && msg.hours_played != null && (
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
            {msg.hours_played.toLocaleString('es')}h jugadas
          </p>
        )}
      </div>

      {/* Chunks expandidos */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--color-hairline-soft)' }}>
          <div style={{
            padding: 'var(--space-xs) var(--space-lg)',
            backgroundColor: 'var(--color-surface-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
              Análisis por chunks
            </span>
            {msg.low_confidence && (
              <button
                onClick={() => push(`/games/${gameId}/review`)}
                className="btn btn-sm"
                style={{
                  fontSize: 10, padding: '3px 8px',
                  backgroundColor: 'rgba(212,160,23,0.1)',
                  color: 'var(--color-warning-text)',
                  border: '1px solid rgba(212,160,23,0.3)',
                }}
              >
                Revisar →
              </button>
            )}
          </div>
          <ChunksPanel messageId={msg._id} preloadedChunks={(msg as any).chunks} />
        </div>
      )}

      {/* URL externa si hay */}
      {msg.url && (
        <div style={{
          padding: '6px var(--space-lg)',
          borderTop: '1px solid var(--color-hairline-soft)',
          backgroundColor: 'var(--color-surface-soft)',
        }}>
          <a
            href={msg.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-eyebrow"
            style={{ color: 'var(--color-primary)', fontSize: 12, textDecoration: 'none' }}
            onClick={e => e.stopPropagation()}
          >
            {t('view_source')} ↗
          </a>
        </div>
      )}
    </article>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function FeedPage() {
  const params = useParams()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { push, replace } = useRouter()
  const { t, language } = useTranslation()
  const gameId = params.gameId as string
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [isFocusFiltersOpen, setIsFocusFiltersOpen] = useState(false)

  // Despachar evento para que el layout reaccione
  const toggleFocusMode = useCallback(() => {
    const next = !isFocusMode
    setIsFocusMode(next)
    window.dispatchEvent(new CustomEvent('lobby-logic-focus-mode', { detail: { active: next } }))
  }, [isFocusMode])

  // Limpiar modo foco al desmontar
  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent('lobby-logic-focus-mode', { detail: { active: false } }))
    }
  }, [])

  // Leer filtros desde URL
  const sourcesParam = searchParams.get('sources')
  const labelsParam = searchParams.get('labels')
  const periodParam = searchParams.get('period')
  const recParam = searchParams.get('rec')
  const lcParam = searchParams.get('lc')
  const hjParam = searchParams.get('hj')
  const highlightedMessageId = searchParams.get('messageId')

  const [activeSources, setActiveSources] = useState<Set<Source>>(
    sourcesParam ? new Set(sourcesParam.split(',') as Source[]) : new Set()
  )
  const [activeLabels, setActiveLabels] = useState<Set<Label>>(
    labelsParam ? new Set(labelsParam.split(',') as Label[]) : new Set()
  )
  const [periodMs, setPeriodMs] = useState<number>(
    periodParam ? Number(periodParam) : 7 * 24 * 60 * 60 * 1000
  )
  const [activeRec, setActiveRec] = useState<'all' | 'recommended' | 'not_recommended'>(
    (recParam as any) || 'all'
  )
  const [onlyLowConf, setOnlyLowConf] = useState(lcParam === '1')
  const [hideJunkGeneric, setHideJunkGeneric] = useState(hjParam === '1')

  // Persistir filtros en URL
  function syncUrl(sources: Set<Source>, labels: Set<Label>, period: number, rec: string, lc: boolean, hj: boolean) {
    const p = new URLSearchParams()
    if (sources.size) p.set('sources', [...sources].join(','))
    if (labels.size) p.set('labels', [...labels].join(','))
    p.set('period', String(period))
    if (rec !== 'all') p.set('rec', rec)
    if (lc) p.set('lc', '1')
    if (hj) p.set('hj', '1')
    replace(`${pathname}?${p.toString()}`, { scroll: false })
  }

  function toggleSource(s: Source) {
    const next = new Set(activeSources)
    next.has(s) ? next.delete(s) : next.add(s)
    setActiveSources(next)
    syncUrl(next, activeLabels, periodMs, activeRec, onlyLowConf, hideJunkGeneric)
  }

  function toggleLabel(l: Label) {
    const next = new Set(activeLabels)
    next.has(l) ? next.delete(l) : next.add(l)
    setActiveLabels(next)
    syncUrl(activeSources, next, periodMs, activeRec, onlyLowConf, hideJunkGeneric)
  }

  function changePeriod(ms: number) {
    setPeriodMs(ms)
    syncUrl(activeSources, activeLabels, ms, activeRec, onlyLowConf, hideJunkGeneric)
  }

  // Deseleccionar todas las etiquetas activas si se activa Ocultar Genéricos/Basura para evitar conflictos
  function toggleHideJunkGeneric() {
    const next = !hideJunkGeneric
    setHideJunkGeneric(next)
    const nextLabels = next ? new Set<Label>() : activeLabels
    if (next) {
      setActiveLabels(new Set())
    }
    syncUrl(activeSources, nextLabels, periodMs, activeRec, onlyLowConf, next)
  }

  function changeRec(val: 'all' | 'recommended' | 'not_recommended') {
    setActiveRec(val)
    syncUrl(activeSources, activeLabels, periodMs, val, onlyLowConf, hideJunkGeneric)
  }

  function toggleLowConf() {
    const next = !onlyLowConf
    setOnlyLowConf(next)
    syncUrl(activeSources, activeLabels, periodMs, activeRec, next, hideJunkGeneric)
  }

  function clearFilters() {
    setActiveSources(new Set())
    setActiveLabels(new Set())
    setPeriodMs(7 * 24 * 60 * 60 * 1000)
    setActiveRec('all')
    setOnlyLowConf(false)
    setHideJunkGeneric(false)
    replace(pathname, { scroll: false })
  }

  const { isLoaded, isSignedIn } = useAuth()
  // Juego activo
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find((g: any) => g._id === gameId)
  const markAsViewed = useMutation(api.games.markGameAsViewed)

  // Capturamos la última vez que vio el feed al cargar por primera vez
  const [initialViewTimestamp, setInitialViewTimestamp] = useState<number | undefined>(undefined)
  const [hasMarked, setHasHasMarked] = useState(false)

  useEffect(() => {
    if (game && initialViewTimestamp === undefined) {
      setInitialViewTimestamp(game.last_viewed_at ?? 0)
    }
  }, [game, initialViewTimestamp])

  useEffect(() => {
    if (game && !hasMarked) {
      markAsViewed({ gameId: game._id as any })
      setHasHasMarked(true)
    }
  }, [game, hasMarked, markAsViewed])

  // Query de mensajes
  const sinceMs = useMemo(() => {
    if (periodMs <= 0) return undefined
    const HOUR = 3600 * 1000
    return Math.floor((Date.now() - periodMs) / HOUR) * HOUR
  }, [periodMs])
  // Enviamos todas las fuentes activas a la query
  const querySources = activeSources.size > 0 ? Array.from(activeSources) : undefined

  // Resolvemos qué etiquetas mandar a la query de Convex
  const queryLabels = useMemo(() => {
    if (activeLabels.size > 0) {
      return Array.from(activeLabels)
    }
    if (hideJunkGeneric) {
      // Retornamos todas las labels analíticas útiles (excluyendo Junk y Generic de Convex)
      return ['Bug', 'Balance', 'Criticism', 'Suggestion', 'Appreciation', 'Performance']
    }
    return undefined
  }, [activeLabels, hideJunkGeneric])

  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.listMessages,
    game
      ? {
        game_id: game.numeric_id,
        source_types: querySources,
        since_ms: sinceMs,
        low_confidence: onlyLowConf ? true : undefined,
        labels: queryLabels,
      }
      : 'skip',
    { initialNumItems: 50 }
  )

  const [isVisualLoading, setIsVisualLoading] = useState(false)

  useEffect(() => {
    if (status === 'LoadingMore') {
      setIsVisualLoading(true)
    } else {
      const timer = setTimeout(() => {
        setIsVisualLoading(false)
      }, 350)
      return () => clearTimeout(timer)
    }
  }, [status])

  // ── Carga y destacado del mensaje directo (Deep-Linking) ───────────────────
  const highlightedMsg = useQuery(
    api.messages.getMessage,
    isLoaded && isSignedIn && highlightedMessageId ? { messageId: highlightedMessageId as any } : 'skip'
  )

  // Filtrado final en cliente (solo si fuera necesario para campos no soportados en query)
  const filtered = useMemo(() => {
    if (!results) return []
    const list = results.filter(msg => {
      if (activeRec === 'all') return true
      // Si hay un filtro activo, solo mostramos mensajes de Steam con esa valoración
      if (msg.source_type !== 'steam') return false 
      const isRec = msg.recommended === true
      return activeRec === 'recommended' ? isRec : !isRec
    })

    // Si hay un mensaje destacado por URL y no está en los resultados paginados, lo inyectamos al principio
    if (highlightedMsg && !list.some(msg => msg._id === highlightedMsg._id)) {
      return [highlightedMsg, ...list]
    }

    return list
  }, [results, activeRec, highlightedMsg])

  const activeFilterCount =
    activeSources.size +
    activeLabels.size +
    (periodMs !== 7 * 24 * 60 * 60 * 1000 ? 1 : 0) +
    (activeRec !== 'all' ? 1 : 0) +
    (onlyLowConf ? 1 : 0) +
    (hideJunkGeneric ? 1 : 0)

  const filterControls = (
    <div 
      className="feed-filters"
      style={{
        backgroundColor: 'var(--color-surface-soft)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        padding: 'var(--space-md) var(--space-lg)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-sm)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
        <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
          {t('source')}
        </span>
        <FilterPill label="Steam" active={activeSources.has('steam')} color="#1a9fff" onClick={() => toggleSource('steam')} icon={<IconSteam />} />
        <FilterPill label="Reddit" active={activeSources.has('reddit')} color="#e05a1a" onClick={() => toggleSource('reddit')} icon={<IconReddit />} />
        <FilterPill label="Discord" active={activeSources.has('discord')} color="#5865f2" onClick={() => toggleSource('discord')} icon={<IconDiscord />} />

        <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
          {t('period')}
        </span>
        <div style={{
          display: 'flex',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-sm)',
          overflow: 'hidden',
          backgroundColor: 'var(--color-canvas)',
        }}>
          {PERIOD_OPTIONS.map(opt => (
            <button key={opt.label} onClick={() => changePeriod(opt.ms)} style={{
              padding: '3px 9px',
              fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600,
              letterSpacing: '0.5px', textTransform: 'uppercase',
              border: 'none', cursor: 'pointer',
              backgroundColor: periodMs === opt.ms ? 'var(--color-primary)' : 'transparent',
              color: periodMs === opt.ms ? 'var(--color-on-primary)' : 'var(--color-muted)',
              transition: 'background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast)',
            }}>
              {opt.label}
            </button>
          ))}
        </div>

        <button
          onClick={toggleLowConf}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '4px 10px',
            fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600,
            letterSpacing: '0.8px', textTransform: 'uppercase',
            border: '1px solid', borderRadius: 'var(--rounded-sm)',
            borderColor: onlyLowConf ? 'var(--color-warning)' : 'var(--color-hairline)',
            backgroundColor: onlyLowConf ? 'rgba(212,160,23,0.1)' : 'transparent',
            color: onlyLowConf ? 'var(--color-warning-text)' : 'var(--color-muted)',
            cursor: 'pointer', transition: 'all var(--transition-fast)',
          }}
        >
          {t('only_review')}
        </button>
      </div>

      {(activeSources.size === 0 || activeSources.has('steam')) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
            {t('recommendation')}
          </span>
          <div style={{
            display: 'flex',
            border: '1px solid var(--color-hairline)',
            borderRadius: 'var(--rounded-sm)',
            overflow: 'hidden',
            backgroundColor: 'var(--color-canvas)',
          }}>
            {[
              { label: t('all'), value: 'all', activeColor: 'var(--color-primary)', textColor: 'var(--color-on-primary)' },
              { label: t('recommended'), value: 'recommended', activeColor: 'rgba(45,122,68,0.12)', textColor: '#2d7a44' },
              { label: t('not_recommended'), value: 'not_recommended', activeColor: 'rgba(165,57,57,0.1)', textColor: '#a53939' },
            ].map(opt => {
              const isActive = activeRec === opt.value
              return (
                <button 
                  key={opt.value} 
                  onClick={() => changeRec(opt.value as any)} 
                  style={{
                    padding: '3px 10px',
                    fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                    letterSpacing: '0.5px', textTransform: 'uppercase',
                    border: 'none', cursor: 'pointer',
                    backgroundColor: isActive ? opt.activeColor : 'transparent',
                    color: isActive ? opt.textColor : 'var(--color-muted)',
                    borderRight: opt.value !== 'not_recommended' ? '1px solid var(--color-hairline)' : 'none',
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
        <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
          {t('label')}
        </span>
        {ANALYTIC_LABELS.map(l => (
          <FilterPill
            key={l} label={translateLabel(l, language)}
            active={activeLabels.has(l)}
            color={labelColor(l)}
            onClick={() => toggleLabel(l)}
          />
        ))}

        {/* Barra divisoria vertical premium para aislar el control de utilidad de las etiquetas */}
        <div style={{
          width: 1,
          height: 18,
          backgroundColor: 'var(--color-hairline)',
          margin: '0 6px',
          alignSelf: 'center',
          flexShrink: 0
        }} />

        {/* Interruptor premium de utilidad para Ocultar Genéricos/Basura */}
        <button
          onClick={toggleHideJunkGeneric}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 12px',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.8px',
            textTransform: 'uppercase',
            border: '1px solid',
            borderColor: hideJunkGeneric ? '#d32f2f' : 'var(--color-hairline)',
            borderRadius: 'var(--rounded-sm)',
            backgroundColor: hideJunkGeneric ? 'rgba(211, 47, 47, 0.08)' : 'var(--color-surface-soft)',
            color: hideJunkGeneric ? '#d32f2f' : 'var(--color-muted)',
            cursor: 'pointer',
            transition: 'all var(--transition-fast)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {language === 'es' ? 'Ocultar Genéricos/Basura' : 'Hide Junk/Generic'}
        </button>

        {activeFilterCount > 0 && (
          <button 
            onClick={clearFilters} 
            style={{
              marginLeft: 'var(--space-sm)',
              fontFamily: 'var(--font-mono)', 
              fontSize: 10, 
              fontWeight: 700,
              letterSpacing: '0.8px', 
              textTransform: 'uppercase',
              color: '#d32f2f',
              backgroundColor: 'rgba(165,57,57,0.06)', 
              border: '1px solid rgba(165,57,57,0.2)', 
              borderRadius: 'var(--rounded-sm)',
              padding: '4px 10px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              transition: 'all var(--transition-fast)',
            }}
          >
            {t('clear_filters')} ({activeFilterCount})
          </button>
        )}
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)', position: 'relative' }}>
      
      {/* Botón flotante para Modo Foco */}
      <motion.button
        layout
        onClick={toggleFocusMode}
        className="btn btn-secondary"
        style={{
          position: 'fixed',
          bottom: 'var(--space-xl)',
          right: 'var(--space-xl)',
          zIndex: 100,
          borderRadius: 'var(--rounded-full)',
          height: 44,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: isFocusMode ? '0 var(--space-md)' : '0',
          width: isFocusMode ? 'auto' : 44,
          gap: isFocusMode ? 10 : 0,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          border: '1px solid',
          borderColor: isFocusMode ? 'var(--color-primary)' : 'var(--color-hairline)',
          backgroundColor: isFocusMode ? 'var(--color-primary)' : 'var(--color-surface-card)',
          color: isFocusMode ? '#ffffff' : 'var(--color-body)',
        }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
      >
        <AnimatePresence mode="wait">
          {isFocusMode ? (
            <motion.div
              key="active"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              style={{ display: 'flex', alignItems: 'center', gap: 10 }}
            >
              <span style={{ 
                fontFamily: 'var(--font-mono)', 
                fontSize: 10, 
                fontWeight: 700, 
                letterSpacing: '1px',
                textTransform: 'uppercase'
              }}>
                {t('focus_active')}
              </span>
              <Minimize2 size={18} />
            </motion.div>
          ) : (
            <motion.div
              key="inactive"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Maximize2 size={18} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {isFocusMode && (
          <>
            <motion.button
              initial={{ opacity: 0, x: 48 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 48 }}
              onClick={() => setIsFocusFiltersOpen(true)}
              className="btn btn-secondary"
              style={{
                position: 'fixed',
                top: '50%',
                right: 0,
                zIndex: 70,
                transform: 'translateY(-50%)',
                borderTopRightRadius: 0,
                borderBottomRightRadius: 0,
                writingMode: 'vertical-rl',
                textOrientation: 'mixed',
                padding: '14px 8px',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.8px',
                textTransform: 'uppercase',
              }}
            >
              {t('filters')}
            </motion.button>

            {isFocusFiltersOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsFocusFiltersOpen(false)}
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 75,
                    backgroundColor: 'rgba(0,0,0,0.18)',
                  }}
                />
                <motion.aside
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                  style={{
                    position: 'fixed',
                    top: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 80,
                    width: 'min(420px, calc(100vw - 32px))',
                    backgroundColor: 'var(--color-canvas)',
                    borderLeft: '1px solid var(--color-hairline)',
                    boxShadow: '-24px 0 60px rgba(0,0,0,0.18)',
                    padding: 'var(--space-lg)',
                    overflowY: 'auto',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
                    <h2 className="text-title-sm" style={{ color: 'var(--color-ink)' }}>{t('filters')}</h2>
                    <button className="btn btn-icon" onClick={() => setIsFocusFiltersOpen(false)} aria-label={t('close_filters')}>
                      <Minimize2 size={16} />
                    </button>
                  </div>
                  {filterControls}
                </motion.aside>
              </>
            )}
          </>
        )}
      </AnimatePresence>

      {/* ── Barra de filtros ── */}
      <AnimatePresence>
        {!isFocusMode && (
          <motion.div 
            initial={{ height: 0, opacity: 0, marginBottom: 0 }}
            animate={{ height: 'auto', opacity: 1, marginBottom: 'var(--space-lg)' }}
            exit={{ height: 0, opacity: 0, marginBottom: 0 }}
            style={{ overflow: 'hidden' }}
          >
            {filterControls}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Contador de resultados ── */}
      {!isFocusMode && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            {status === 'LoadingFirstPage'
              ? 'Cargando…'
              : `${filtered.length} ${t('loaded_messages')}`
            }
          </span>
          {activeFilterCount > 0 && (
            <span className="text-eyebrow" style={{ color: 'var(--color-primary)', fontSize: 10 }}>
              {activeFilterCount} {t('active_filters')}
            </span>
          )}
        </div>
      )}

      {/* ── Lista de mensajes ── */}
      {status === 'LoadingFirstPage' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={'skel-' + i} style={{
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 'var(--rounded-lg)',
              padding: 'var(--space-md) var(--space-lg)',
              display: 'flex', flexDirection: 'column', gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div className="skeleton" style={{ height: 14, width: 60, borderRadius: 2 }} />
                <div className="skeleton" style={{ height: 12, width: 80 }} />
              </div>
              <div className="skeleton" style={{ height: 14, width: '90%' }} />
              <div className="skeleton" style={{ height: 14, width: '75%' }} />
              <div className="skeleton" style={{ height: 14, width: '55%' }} />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{
          padding: 'var(--space-section)',
          backgroundColor: 'var(--color-surface-soft)',
          border: '1px dashed var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          textAlign: 'center',
        }}>
          <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
            {t('no_messages_match')}
          </p>
          <button onClick={clearFilters} className="btn btn-ghost btn-sm" style={{ marginTop: 'var(--space-md)' }}>
            {t('clear_filters')}
          </button>
        </div>
      ) : (
        <motion.div 
          layout
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: 'var(--space-sm)',
            maxWidth: '100%',
            margin: '0',
            width: '100%',
            transition: 'max-width 300ms ease, margin 300ms ease'
          }}
        >
          <AnimatePresence mode="popLayout">
            {filtered.map((msg, i) => (
              <motion.div
                key={msg._id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2, delay: Math.min(i * 0.015, 0.15) }}
              >
                <MessageCard 
                  msg={msg} 
                  gameId={gameId} 
                  activeLabels={Array.from(activeLabels)} 
                  autoExpand={msg._id === highlightedMessageId || msg.source_id === highlightedMessageId}
                  lastViewedAt={initialViewTimestamp}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}


      {status === 'CanLoadMore' && (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 'var(--space-md)' }}>
          <button
            onClick={() => loadMore(20)}
            className="btn btn-secondary"
            style={{ minWidth: 200, justifyContent: 'center' }}
          >
            Cargar más mensajes
          </button>
        </div>
      )}

      {(status === 'LoadingMore' || isVisualLoading) && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: 'var(--space-md)', paddingBottom: 'var(--space-md)' }}>
          <svg 
            width="28" 
            height="28" 
            viewBox="0 0 24 24" 
            fill="none" 
            style={{ 
              animation: 'spin 1s linear infinite',
              color: 'var(--color-primary)' 
            }}
          >
            <circle cx="12" cy="12" r="10" stroke="var(--color-hairline)" strokeWidth="3" style={{ opacity: 0.3 }} />
            <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted-soft)', fontSize: 10.5, letterSpacing: '0.5px' }}>
            Cargando más mensajes…
          </span>
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      )}

      {status === 'Exhausted' && filtered.length > 0 && (
        <div style={{ textAlign: 'center', paddingTop: 'var(--space-md)' }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            Todos los mensajes cargados · {filtered.length} en total
          </span>
        </div>
      )}
    </div>
  )
}
