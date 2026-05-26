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
import { translateLabel } from '@/lib/labels'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { enUS, es as esLocale } from 'date-fns/locale'

// ─── Constantes ───────────────────────────────────────────────────────────────

const LABELS = ['Bug', 'Balance', 'Crítica', 'Sugerencia', 'Aprecio', 'Rendimiento'] as const
type Label = typeof LABELS[number]

const SOURCES = ['steam', 'reddit', 'discord'] as const
type Source = typeof SOURCES[number]

const LABEL_COLORS: Record<string, string> = {
  Bug: '#c64545',
  Balance: '#d4a017',
  Crítica: '#6c6a64',
  Sugerencia: '#5db8a6',
  Aprecio: '#5db872',
  Rendimiento: '#cc785c',
  Genérico: '#64748B',
  // Fallbacks para datos en inglés del backend
  Criticism: '#6c6a64',
  Suggestion: '#5db8a6',
  Appreciation: '#5db872',
  Performance: '#cc785c',
  Generic: '#64748B',
}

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
  const color = LABEL_COLORS[translatedLabel] || LABEL_COLORS[label] || 'var(--color-muted)'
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
                  <span key={l} className={`badge badge-${tl.toLowerCase().replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u')}`} style={{ fontSize: 12 }}>
                    {tl}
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
  const [expanded, setExpanded] = useState(autoExpand)
  const cardRef = useRef<HTMLElement>(null)

  const isNew = lastViewedAt ? msg._creationTime > lastViewedAt : false

  useEffect(() => {
    if (autoExpand && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [autoExpand])

  const sourceIcon = msg.source_type === 'steam'
    ? <IconSteam size={11} />
    : msg.source_type === 'reddit'
      ? <IconReddit size={11} />
      : <IconDiscord size={11} />

  const sourceColor = SOURCE_COLORS[msg.source_type as Source] ?? 'var(--color-muted)'

  return (
    <article ref={cardRef} style={{
      backgroundColor: 'var(--color-canvas)',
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
            <div style={{ position: 'relative' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.8px',
                color: sourceColor, padding: '2px 6px',
                border: `1px solid ${sourceColor}30`,
                borderRadius: 'var(--rounded-sm)',
                backgroundColor: `${sourceColor}10`,
              }}>
                {sourceIcon}
                {msg.source_type}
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

            {/* Metadatos Discord — muestra channel_name si existe, fallback a channel_id */}
            {msg.source_type === 'discord' && (msg.channel_name || msg.channel_id) && (
              <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>
                #{msg.channel_name || msg.channel_id}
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
                {msg.recommended ? 'Recomendado' : 'No recomendado'}
              </span>
            )}

            {/* Metadatos Reddit */}
            {msg.source_type === 'reddit' && msg.reddit_type && (
              <span className="text-eyebrow" style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                {msg.reddit_type === 'post' ? 'Publicación' : 'Comentario'}
              </span>
            )}

            {/* Low confidence */}
            {msg.low_confidence && (
              <span className="badge badge-warning" style={{ fontSize: 12 }}>revisión</span>
            )}

            {/* Etiquetas de chunks */}
            {msg.labels?.map((label: string) => (
              <span key={label} className={`badge badge-${label.toLowerCase().replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u')}`} style={{ fontSize: 12 }}>
                {label}
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span suppressHydrationWarning className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
              {formatDistanceToNow(new Date(msg.timestamp * 1000), { addSuffix: true, locale: es })}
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
        }}>
          <HighlightedText 
            messageId={msg._id} 
            fullText={msg.text} 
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
                  color: 'var(--color-warning)',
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
            Ver fuente original ↗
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
  const gameId = params.gameId as string
  const [isFocusMode, setIsFocusMode] = useState(false)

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
  const lcParam = searchParams.get('lc')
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
  const [onlyLowConf, setOnlyLowConf] = useState(lcParam === '1')

  // Persistir filtros en URL
  function syncUrl(sources: Set<Source>, labels: Set<Label>, period: number, lc: boolean) {
    const p = new URLSearchParams()
    if (sources.size) p.set('sources', [...sources].join(','))
    if (labels.size) p.set('labels', [...labels].join(','))
    p.set('period', String(period))
    if (lc) p.set('lc', '1')
    replace(`${pathname}?${p.toString()}`, { scroll: false })
  }

  function toggleSource(s: Source) {
    const next = new Set(activeSources)
    next.has(s) ? next.delete(s) : next.add(s)
    setActiveSources(next)
    syncUrl(next, activeLabels, periodMs, onlyLowConf)
  }

  function toggleLabel(l: Label) {
    const next = new Set(activeLabels)
    next.has(l) ? next.delete(l) : next.add(l)
    setActiveLabels(next)
    syncUrl(activeSources, next, periodMs, onlyLowConf)
  }

  function changePeriod(ms: number) {
    setPeriodMs(ms)
    syncUrl(activeSources, activeLabels, ms, onlyLowConf)
  }

  function toggleLowConf() {
    const next = !onlyLowConf
    setOnlyLowConf(next)
    syncUrl(activeSources, activeLabels, periodMs, next)
  }

  function clearFilters() {
    setActiveSources(new Set())
    setActiveLabels(new Set())
    setPeriodMs(7 * 24 * 60 * 60 * 1000)
    setOnlyLowConf(false)
    replace(pathname, { scroll: false })
  }

  const { isLoaded, isSignedIn } = useAuth()
  // Juego activo
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find(g => g._id === gameId)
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

  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.listMessages,
    game
      ? {
        game_id: game.numeric_id,
        source_types: querySources,
        since_ms: sinceMs,
        low_confidence: onlyLowConf ? true : undefined,
        labels: activeLabels.size > 0 ? Array.from(activeLabels) : undefined,
      }
      : 'skip',
    { initialNumItems: 50 }
  )

  // Filtrado final en cliente (solo si fuera necesario para campos no soportados en query)
  const filtered = results ?? []

  const activeFilterCount =
    activeSources.size +
    activeLabels.size +
    (periodMs !== 7 * 24 * 60 * 60 * 1000 ? 1 : 0) +
    (onlyLowConf ? 1 : 0)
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
          border: '1px solid var(--color-hairline)',
          backgroundColor: isFocusMode ? 'var(--color-ink)' : 'var(--color-canvas)',
          color: isFocusMode ? 'var(--color-on-dark)' : 'var(--color-body)',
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
                Foco Activo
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

      {/* ── Barra de filtros ── */}
      <AnimatePresence>
        {!isFocusMode && (
          <motion.div 
            initial={{ height: 0, opacity: 0, marginBottom: 0 }}
            animate={{ height: 'auto', opacity: 1, marginBottom: 'var(--space-lg)' }}
            exit={{ height: 0, opacity: 0, marginBottom: 0 }}
            style={{ overflow: 'hidden' }}
          >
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
              {/* Fila 1: Fuentes + período */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
                  Fuente
                </span>
                <FilterPill
                  label="Steam" active={activeSources.has('steam')}
                  color="#1a9fff" onClick={() => toggleSource('steam')}
                  icon={<IconSteam />}
                />
                <FilterPill
                  label="Reddit" active={activeSources.has('reddit')}
                  color="#e05a1a" onClick={() => toggleSource('reddit')}
                  icon={<IconReddit />}
                />
                <FilterPill
                  label="Discord" active={activeSources.has('discord')}
                  color="#5865f2" onClick={() => toggleSource('discord')}
                  icon={<IconDiscord />}
                />

                <div className="divider" style={{ width: 1, height: 16, backgroundColor: 'var(--color-hairline)', margin: '0 4px' }} />

                {/* Período */}
                <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
                  Período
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

                {/* Low confidence */}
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
                    color: onlyLowConf ? 'var(--color-warning)' : 'var(--color-muted)',
                    cursor: 'pointer', transition: 'all var(--transition-fast)',
                  }}
                >
                  Solo revisión pendiente
                </button>

                {/* Limpiar */}
                {activeFilterCount > 0 && (
                  <button onClick={clearFilters} style={{
                    marginLeft: 'auto',
                    fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600,
                    letterSpacing: '0.8px', textTransform: 'uppercase',
                    color: 'var(--color-muted)',
                    background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0',
                  }}>
                    Limpiar ({activeFilterCount})
                  </button>
                )}
              </div>

              {/* Fila 2: Etiquetas */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10, flexShrink: 0 }}>
                  Etiqueta
                </span>
                {LABELS.map(l => (
                  <FilterPill
                    key={l} label={l}
                    active={activeLabels.has(l)}
                    color={LABEL_COLORS[l]}
                    onClick={() => toggleLabel(l)}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Contador de resultados ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
          {status === 'LoadingFirstPage'
            ? 'Cargando…'
            : `${filtered.length} mensaje${filtered.length !== 1 ? 's' : ''} cargados`
          }
        </span>
        {activeFilterCount > 0 && !isFocusMode && (
          <span className="text-eyebrow" style={{ color: 'var(--color-primary)', fontSize: 10 }}>
            {activeFilterCount} filtro{activeFilterCount > 1 ? 's' : ''} activo{activeFilterCount > 1 ? 's' : ''}
          </span>
        )}
      </div>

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
            No hay mensajes que coincidan con los filtros aplicados.
          </p>
          <button onClick={clearFilters} className="btn btn-ghost btn-sm" style={{ marginTop: 'var(--space-md)' }}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <motion.div 
          layout
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: 'var(--space-sm)',
            maxWidth: isFocusMode ? '1400px' : 'none',
            margin: isFocusMode ? '0 auto' : '0',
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
                transition={{ duration: 0.2, delay: i * 0.05 }}
              >
                <MessageCard 
                  msg={msg} 
                  gameId={gameId} 
                  activeLabels={Array.from(activeLabels)} 
                  autoExpand={msg._id === highlightedMessageId}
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

      {status === 'LoadingMore' && (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 'var(--space-md)' }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
            Cargando más…
          </span>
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
