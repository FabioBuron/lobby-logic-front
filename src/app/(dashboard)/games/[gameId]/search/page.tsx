'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useAction } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { motion, AnimatePresence } from 'framer-motion'
import { Settings2, ChevronDown, ChevronUp, Plus, X } from 'lucide-react'
import { translateLabel } from '@/lib/labels'
import { useTranslation } from '@/lib/i18n/LocalizationContext'


// ─── Tipos ────────────────────────────────────────────────────────────────────

type SearchMessage = {
  _id:           string
  source_type:   string
  source_id:     string
  game_id:       number
  text:          string
  timestamp:     number
  fetched_at:    number
  low_confidence: boolean
  recommended?:  boolean
  hours_played?: number
  channel_id?:   string
  is_reply?:     boolean
  reddit_type?:  string
  url?:          string
  score?:        number
}

type SearchChunk = {
  chunk_id:          string
  chunk_text:        string
  score:             number
  labels:            string[]
  confidence_scores: Record<string, number>
  cache_hit:         boolean
  message:           SearchMessage | null  // objeto anidado según §9.1
}

type SearchResponse = {
  chunks:   SearchChunk[]   // campo real según contrato §9.1
  messages: SearchMessage[] // mensajes padre únicos
}

type EngineStatus = 'unknown' | 'checking' | 'ok' | 'down'

// ─── Constantes ───────────────────────────────────────────────────────────────

const SUGGESTED_QUERIES = [
  'el juego se cierra solo al entrar en partida',
  'caídas de fps en zonas abiertas',
  'problema de balance con las armas',
  'los servidores tienen mucha latencia',
  'crash al cargar la pantalla de inicio',
  'bug en el sistema de inventario',
  'el matchmaking tarda demasiado',
  'gráficos con artefactos visuales',
]

const LABEL_COLORS: Record<string, string> = {
  Bug:           '#c64545',
  Balance:       '#d4a017',
  Crítica:       '#6c6a64',
  Sugerencia:    '#5db8a6',
  Aprecio:       '#5db872',
  Rendimiento:   '#cc785c',
  // Fallbacks
  Criticism:     '#6c6a64',
  Suggestion:    '#5db8a6',
  Appreciation: '#5db872',
  Performance:  '#cc785c',
  }

const SOURCE_COLORS: Record<string, string> = {
  discord: '#5865f2',
  steam:   '#1a9fff',
  reddit:  '#e05a1a',
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSearch({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M13.5 13.5L18 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

function IconSpinner({ size = 16 }: { size?: number }) {
  return (
    <span style={{
      display: 'inline-block', width: size, height: size,
      border: '2px solid rgba(255,255,255,0.2)',
      borderTopColor: 'var(--color-on-primary)',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
  )
}

function IconWarning({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M7 1L13 13H1L7 1Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
      <path d="M7 5.5v3M7 10.5v.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
    </svg>
  )
}

function IconRetry({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <path d="M10 6A4 4 0 0 1 2 6M2 6L2 3M2 3H5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

// ─── Score badge ─────────────────────────────────────────────────────────────

function ScoreBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const isHigh   = pct >= 85
  const isMedium = pct >= 70 && pct < 85

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 52,
      padding: '6px 8px',
      borderRadius: 'var(--rounded-md)',
      backgroundColor: isHigh
        ? 'rgba(93,184,114,0.1)'
        : isMedium
          ? 'rgba(212,160,23,0.1)'
          : 'rgba(110,106,100,0.1)',
      border: `1px solid ${
        isHigh   ? 'rgba(93,184,114,0.25)'
        : isMedium ? 'rgba(212,160,23,0.25)'
        :             'rgba(110,106,100,0.2)'
      }`,
    }}>
      <span style={{
        fontFamily: 'var(--font-mono)',
        fontSize: 15, fontWeight: 700,
        color: isHigh
          ? 'var(--color-success)'
          : isMedium
            ? 'var(--color-warning-text)'
            : 'var(--color-muted)',
        lineHeight: 1,
      }}>
        {pct}
      </span>
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: 8, fontWeight: 500,
        color: 'var(--color-muted)', marginTop: 2, letterSpacing: '0.5px',
      }}>
        %
      </span>
    </div>
  )
}

// ─── Result card ─────────────────────────────────────────────────────────────

function ResultCard({ chunk, index, gameId, onNavigate }: {
  chunk: SearchChunk
  index: number
  gameId: string
  onNavigate: (messageId: string) => void
}) {
  const { language } = useTranslation()
  const isLowSimilarity = chunk.score < 0.45
  const msg = chunk.message
  const sourceColor = SOURCE_COLORS[msg?.source_type ?? ''] ?? 'var(--color-muted)'

  return (
    <div style={{
      backgroundColor: 'var(--color-canvas)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      overflow: 'hidden',
      transition: 'border-color var(--transition-fast)',
    }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--color-surface-cream-strong)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--color-hairline)'}
    >
      {/* Aviso baja similitud */}
      {isLowSimilarity && (
        <div style={{
          backgroundColor: 'rgba(212,160,23,0.08)',
          borderBottom: '1px solid rgba(212,160,23,0.2)',
          padding: '5px var(--space-md)',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ color: 'var(--color-warning-text)' }}><IconWarning size={11} /></span>
          <span className="text-eyebrow" style={{ color: 'var(--color-warning-text)', fontSize: 9 }}>
            {language === 'en' ? 'Low similarity — approximate result' : 'Similitud baja — resultado aproximado'}
          </span>
        </div>
      )}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr auto',
        gap: 'var(--space-md)',
        padding: 'var(--space-md) var(--space-lg)',
        alignItems: 'start',
      }}>
        {/* Score */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 8 }}>
            #{String(index + 1).padStart(2, '0')}
          </span>
          <ScoreBadge score={chunk.score} />
        </div>

        {/* Contenido */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
          {/* Chunk text */}
          <p className="text-body-sm" style={{
            color: 'var(--color-body-strong)',
            lineHeight: 1.6,
          }}>
            {chunk.chunk_text}
          </p>

          {/* Etiquetas */}
          {chunk.labels.length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {chunk.labels.map(l => {
                const translated = translateLabel(l)
                return (
                  <span key={l} className={`badge badge-${translated.toLowerCase().replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u')}`} style={{ fontSize: 9 }}>
                    {translated}
                  </span>
                )
              })}
            </div>
          )}
          {/* Mensaje padre truncado */}
          {msg && (
            <div style={{
              backgroundColor: 'var(--color-surface-soft)',
              border: '1px solid var(--color-hairline-soft)',
              borderRadius: 'var(--rounded-md)',
              padding: 'var(--space-xs) var(--space-sm)',
              marginTop: 2,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 3 }}>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.6px',
                  color: sourceColor,
                }}>
                  {msg.source_type}
                </span>
                 <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 9 }}>
                  {language === 'en' ? 'Original message' : 'Mensaje origen'}
                </span>
                {msg.url && (
                  <a
                    href={msg.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-eyebrow"
                    style={{ color: 'var(--color-primary)', fontSize: 9, textDecoration: 'none', marginLeft: 'auto' }}
                    onClick={e => e.stopPropagation()}
                  >
                    {language === 'en' ? '↗ source' : '↗ fuente'}
                  </a>
                )}
              </div>
              <p className="text-body-sm" style={{
                color: 'var(--color-muted)',
                fontSize: 12,
                overflow: 'hidden',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
              }}>
                {msg.text}
              </p>
            </div>
          )}
        </div>

        {/* Acción */}
        <div>
          <button
            onClick={() => msg?._id && onNavigate(msg._id)}
            className="btn btn-ghost btn-sm"
            disabled={!msg?._id}
            style={{
              fontSize: 11, padding: '4px 8px',
              color: 'var(--color-primary)',
              border: '1px solid var(--color-primary)',
              opacity: 0.8,
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = '1'}
            onMouseLeave={e => e.currentTarget.style.opacity = '0.8'}
          >
            {language === 'en' ? 'View →' : 'Ver →'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Estado vacío / explicativo ───────────────────────────────────────────────

function EmptyState({ 
  queries, 
  onSuggestion, 
  onDelete, 
  onAdd, 
  disabled 
}: { 
  queries: string[], 
  onSuggestion: (q: string) => void,
  onDelete: (q: string) => void,
  onAdd: (q: string) => void,
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [newQuery, setNewQuery] = useState('')

  const handleAdd = () => {
    if (newQuery.trim()) {
      onAdd(newQuery.trim())
      setNewQuery('')
    }
  }

  return (
    <div style={{ marginTop: 'var(--space-md)' }}>
      <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-sm)', fontSize: 10 }}>
        {t('quick_search_tags')}
      </p>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
        gap: 'var(--space-sm)',
        marginBottom: 'var(--space-md)',
      }}>
        {queries.map(q => (
          <div
            key={q}
            style={{
              display: 'flex',
              alignItems: 'stretch',
              backgroundColor: 'var(--color-surface-soft)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 'var(--rounded-md)',
              overflow: 'hidden',
              transition: 'all var(--transition-fast)',
            }}
          >
            <button
              onClick={() => onSuggestion(q)}
              disabled={disabled}
              style={{
                flex: 1,
                padding: 'var(--space-sm) var(--space-md)',
                textAlign: 'left',
                cursor: disabled ? 'default' : 'pointer',
                fontFamily: 'var(--font-sans)',
                fontSize: 13,
                color: disabled ? 'var(--color-muted-soft)' : 'var(--color-body)',
                lineHeight: 1.4,
                background: 'none',
                border: 'none',
                opacity: disabled ? 0.6 : 1,
              }}
              onMouseEnter={e => {
                if (!disabled) {
                  e.currentTarget.parentElement!.style.borderColor = 'var(--color-primary)'
                  e.currentTarget.parentElement!.style.backgroundColor = 'var(--color-surface-card)'
                }
              }}
              onMouseLeave={e => {
                if (!disabled) {
                  e.currentTarget.parentElement!.style.borderColor = 'var(--color-hairline)'
                  e.currentTarget.parentElement!.style.backgroundColor = 'var(--color-surface-soft)'
                }
              }}
            >
              <span style={{ color: disabled ? 'var(--color-muted-soft)' : 'var(--color-primary)', marginRight: 6, fontSize: 11 }}>→</span>
              {q}
            </button>
            <button
              onClick={() => onDelete(q)}
              title={t('delete_tag')}
              style={{
                padding: '0 var(--space-sm)',
                background: 'none',
                border: 'none',
                borderLeft: '1px solid var(--color-hairline)',
                cursor: 'pointer',
                color: 'var(--color-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'color var(--transition-fast)',
              }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--color-error)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--color-muted)'}
            >
              <X size={14} />
            </button>
          </div>
        ))}

        {/* Añadir nuevo tag */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          backgroundColor: 'var(--color-canvas)',
          border: '1px dashed var(--color-hairline)',
          borderRadius: 'var(--rounded-md)',
          padding: '4px 4px 4px 12px',
          minHeight: 46,
        }}>
          <input 
            type="text"
            placeholder={t('quick_tag_placeholder')}
            value={newQuery}
            onChange={e => setNewQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              fontSize: 13,
              outline: 'none',
              color: 'var(--color-body)',
            }}
          />
          <button 
            onClick={handleAdd}
            disabled={!newQuery.trim()}
            style={{
              width: 28, height: 28,
              borderRadius: 'var(--rounded-sm)',
              backgroundColor: newQuery.trim() ? 'var(--color-primary)' : 'var(--color-surface-soft)',
              color: 'white',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background-color var(--transition-fast)',
            }}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function SearchPage() {
  const params  = useParams()
  const router  = useRouter()
  const gameId  = params.gameId as string

  const [query, setQuery]         = useState('')
  const [minScore, setMinScore]   = useState(0.35)
  const [limit, setLimit]         = useState(20)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [loading, setLoading]     = useState(false)
  const [results, setResults]     = useState<SearchResponse | null>(null)
  const [error, setError]         = useState<string | null>(null)
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('unknown')
  const [history, setHistory]     = useState<string[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [suggestedQueries, setSuggestedQueries] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)

  // Cargar tags guardados o usar defaults
  useEffect(() => {
    const saved = localStorage.getItem('lobby-logic-search-tags:v1')
    if (saved) {
      try {
        setSuggestedQueries(JSON.parse(saved))
      } catch {
        setSuggestedQueries(SUGGESTED_QUERIES)
      }
    } else {
      setSuggestedQueries(SUGGESTED_QUERIES)
    }
  }, [])

  // Guardar tags cuando cambien
  const saveTags = (newTags: string[]) => {
    setSuggestedQueries(newTags)
    localStorage.setItem('lobby-logic-search-tags:v1', JSON.stringify(newTags))
  }

  const handleAddTag = (q: string) => {
    if (!suggestedQueries.includes(q)) {
      saveTags([...suggestedQueries, q])
    }
  }

  const handleDeleteTag = (q: string) => {
    saveTags(suggestedQueries.filter(t => t !== q))
  }

  const { isLoaded, isSignedIn } = useAuth()
  const { t, language } = useTranslation()
  // Juego activo
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game  = games?.find((g: any) => g._id === gameId)

  // ── Health check del motor ────────────────────────────────────────────────

  const checkHealth = useCallback(async () => {
    setEngineStatus('checking')
    try {
      const res = await fetch('/api/search/health', { method: 'GET' })
      setEngineStatus(res.ok ? 'ok' : 'down')
    } catch {
      setEngineStatus('down')
    }
  }, [])

  useEffect(() => {
    checkHealth()
  }, [checkHealth])

  // Cerrar dropdown de historial al hacer click fuera
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setShowHistory(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // ── Búsqueda ──────────────────────────────────────────────────────────────

  async function handleSearch(q?: string) {
    const searchQuery = q ?? query
    if (!searchQuery.trim() || !game) return
    if (engineStatus === 'down') return

    setLoading(true)
    setError(null)
    setResults(null)
    setShowMobileFilters(false)

    // Guardar en historial de sesión
    setHistory(prev => [searchQuery, ...prev.filter(h => h !== searchQuery)].slice(0, 8))

    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query:          searchQuery,
          game_id:        gameId,
          min_score:      minScore,
          limit,
        }),
      })
      if (res.status === 503) {
        setEngineStatus('down')
        setError('motor_unavailable')
        return
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? (language === 'en' ? 'Search error' : 'Error en la búsqueda'))
        return
      }

      const data: SearchResponse = await res.json()
      setResults(data)
    } catch {
      setError(language === 'en' ? 'Network error connecting to search engine' : 'Error de red al conectar con el buscador')
    } finally {
      setLoading(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      setShowHistory(false)
      handleSearch()
    }
    if (e.key === 'Escape') setShowHistory(false)
  }

  function handleSuggestion(q: string) {
    setQuery(q)
    setShowHistory(false)
    handleSearch(q)
  }

  // ── Navegar al mensaje ────────────────────────────────────────────────────

  function navigateToMessage(messageId: string) {
    // El message_id en resultados de búsqueda es el source_id del scraper.
    // Navegar al feed — el usuario puede buscar manualmente.
    // Cuando se implemente deep-link con getMessageBySource, se puede pasar el _id aquí.
    router.push(`/games/${gameId}/feed?messageId=${messageId}`)
  }

  const engineIsDown = engineStatus === 'down'
  const engineOk     = engineStatus === 'ok'

  const [showInfo, setShowInfo] = useState(false)

  return (
    <div className="search-container">
      {/* ── Header (Spans both columns) ── */}
      <div style={{ gridColumn: '1 / -1', marginBottom: 'var(--space-md)' }}>
        <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
          {language === 'en' ? 'Semantic Search' : 'Búsqueda semántica'}
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', flexWrap: 'wrap' }}>
          <h2 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
            {language === 'en' ? 'Search by meaning' : 'Busca por significado'}
          </h2>
          
          {/* ── Estado del motor (Ultra-compacto) ── */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: 6,
            padding: '0 10px',
            backgroundColor: 'var(--color-surface-soft)',
            borderRadius: 'var(--rounded-full)',
            border: '1px solid var(--color-hairline)',
            height: 24,
            marginTop: 4
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
              backgroundColor: engineStatus === 'ok' ? 'var(--color-success)' : engineStatus === 'down' ? 'var(--color-error)' : 'var(--color-warning)',
              animation: engineStatus === 'ok' ? 'pulse 2s infinite' : 'none'
            }} />
            <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', letterSpacing: '0.5px' }}>
              {language === 'en' ? 'SEARCH ENGINE' : 'MOTOR DE BÚSQUEDA'}
            </span>
            {engineIsDown && (
              <button 
                onClick={checkHealth} 
                title={t('retry_connection')}
                style={{ background: 'none', border: 'none', padding: '0 0 0 2px', cursor: 'pointer', color: 'var(--color-primary)', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center' }}
              >
                ↻
              </button>
            )}
          </div>

          {/* ── Toggle Filtros Móvil ── */}
          <button 
            className="btn btn-ghost filter-toggle-mobile"
            onClick={() => setShowMobileFilters(!showMobileFilters)}
            style={{ 
              display: 'none', 
              marginLeft: 'auto', 
              gap: 8, 
              fontSize: 12,
              border: `1px solid ${showMobileFilters ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
              backgroundColor: showMobileFilters ? 'var(--color-surface-soft)' : 'transparent',
              color: showMobileFilters ? 'var(--color-primary)' : 'var(--color-muted)'
            }}
          >
            <Settings2 size={14} />
              {showMobileFilters ? t('close_filters') : t('filters')}
            {showMobileFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* Columna Principal: Buscador + Resultados */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
        
        {/* ── Filtros Expandibles Móvil ── */}
        <AnimatePresence>
          {showMobileFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0, marginBottom: 0 }}
              animate={{ height: 'auto', opacity: 1, marginBottom: 24 }}
              exit={{ height: 0, opacity: 0, marginBottom: 0 }}
              style={{ overflow: 'hidden' }}
            >
              <SearchFiltersContent 
                minScore={minScore} setMinScore={setMinScore}
                limit={limit} setLimit={setLimit}
                showInfo={showInfo} setShowInfo={setShowInfo}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Input de búsqueda ── */}
        <div style={{
          backgroundColor: 'var(--color-surface-card)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          padding: 'var(--space-lg)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-md)',
          boxShadow: 'var(--shadow-sm)',
          marginBottom: 'var(--space-lg)'
        }}>
          <div style={{ display: 'flex', gap: 'var(--space-sm)', position: 'relative' }} ref={historyRef}>
            <div style={{ flex: 1, position: 'relative' }}>
              <div style={{
                position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                color: 'var(--color-muted-soft)', pointerEvents: 'none',
              }}>
                <IconSearch size={16} />
              </div>
              <input
                ref={inputRef}
                className="input"
                type="text"
                value={query}
                onChange={e => { setQuery(e.target.value); if (!showHistory && e.target.value) setShowHistory(true) }}
                onKeyDown={handleKeyDown}
                onFocus={() => { if (history.length > 0) setShowHistory(true) }}
                placeholder={language === 'en' ? "E.g., game crashes upon joining match…" : "Ej: el juego se congela al entrar en partida…"}
                disabled={engineIsDown}
                style={{ paddingLeft: 40, fontSize: 15 }}
              />

              {/* Historial dropdown */}
              {showHistory && history.length > 0 && (
                <div style={{
                  position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
                  backgroundColor: 'var(--color-canvas)',
                  border: '1px solid var(--color-hairline)',
                  borderRadius: 'var(--rounded-md)',
                  zIndex: 50,
                  overflow: 'hidden',
                }}>
                  <div style={{ padding: '6px var(--space-sm)' }}>
                    <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 9, marginBottom: 4 }}>
                      {language === 'en' ? 'Recent searches' : 'Búsquedas recientes'}
                    </p>
                    {history.map(h => (
                      <button
                        key={h}
                        onMouseDown={() => handleSuggestion(h)}
                        style={{
                          display: 'block', width: '100%', textAlign: 'left',
                          padding: '5px 6px',
                          fontFamily: 'var(--font-sans)', fontSize: 13,
                          color: 'var(--color-body)', background: 'none', border: 'none',
                          cursor: 'pointer', borderRadius: 'var(--rounded-sm)',
                        }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--color-surface-soft)'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <span style={{ color: 'var(--color-muted)', marginRight: 6, fontSize: 11 }}>↺</span>
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => { setShowHistory(false); handleSearch() }}
              className="btn btn-primary"
              disabled={loading || !query.trim() || engineIsDown}
              style={{ minWidth: 130, justifyContent: 'center', flexShrink: 0 }}
            >
                {loading ? <IconSpinner size={14} /> : t('search_action')}
            </button>
          </div>
        </div>

        {/* ── Resultados y Estados ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {loading && (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              gap: 'var(--space-md)', padding: 'var(--space-xl)',
              backgroundColor: 'var(--color-surface-soft)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 'var(--rounded-lg)',
            }}>
              <div style={{
                width: 32, height: 32,
                border: '2px solid var(--color-hairline)',
                borderTopColor: 'var(--color-primary)',
                borderRadius: '50%',
                animation: 'spin 0.7s linear infinite',
              }} />
              <div style={{ textAlign: 'center' }}>
                <p className="text-label-sm" style={{ color: 'var(--color-body-strong)', marginBottom: 4 }}>
                  {language === 'en' ? 'Processing semantic search' : 'Procesando búsqueda semántica'}
                </p>
                <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
                  {language === 'en' ? 'Searching vector space…' : 'Buscando en vectores…'}
                </p>
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="banner banner-error">
              <IconWarning />
              <div>
                <p className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>
                  {error === 'motor_unavailable' ? t('engine_unavailable') : error}
                </p>
              </div>
            </div>
          )}

          {results && results.chunks.length === 0 && !loading && (
            <div style={{
              padding: 'var(--space-xl)', textAlign: 'center',
              backgroundColor: 'var(--color-surface-soft)',
              border: '1px dashed var(--color-hairline)',
              borderRadius: 'var(--rounded-lg)',
            }}>
              <p className="text-title-sm" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)' }}>
                {language === 'en' ? 'No results' : 'Sin resultados'}
              </p>
              <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                {language === 'en' ? 'Try other terms or decrease the minimum similarity.' : 'Intenta con otros términos o reduce la similitud mínima.'}
              </p>
            </div>
          )}

          {results && results.chunks.length > 0 && !loading && (
            <motion.div 
              initial="hidden"
              animate="show"
              variants={{
                hidden: { opacity: 0 },
                show: {
                  opacity: 1,
                  transition: { staggerChildren: 0.05 }
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}
            >
              <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
                {language === 'en' 
                  ? `${results.chunks.length} result${results.chunks.length !== 1 ? 's' : ''}` 
                  : `${results.chunks.length} resultado${results.chunks.length !== 1 ? 's' : ''}`}
              </p>
              {results.chunks.map((chunk, i) => (
                <motion.div 
                  key={chunk.chunk_id}
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    show: { opacity: 1, y: 0 }
                  }}
                >
                  <ResultCard
                    chunk={chunk}
                    index={i}
                    gameId={gameId}
                    onNavigate={navigateToMessage}
                  />
                </motion.div>
              ))}
            </motion.div>
          )}

          {!results && !loading && !error && (
            <EmptyState 
              queries={suggestedQueries}
              onSuggestion={handleSuggestion}
              onAdd={handleAddTag}
              onDelete={handleDeleteTag}
              disabled={engineIsDown}
            />
          )}
        </div>
      </div>

      {/* Columna Derecha: Sidebar (Parámetros) — Visible solo en Desktop */}
      <div className="search-sidebar-desktop" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        <SearchFiltersContent 
          minScore={minScore} setMinScore={setMinScore}
          limit={limit} setLimit={setLimit}
          showInfo={showInfo} setShowInfo={setShowInfo}
        />
      </div>

      <style>{`
        .search-container {
          display: grid;
          grid-template-columns: 1fr 320px;
          gap: var(--space-xl);
          width: 100%;
          align-items: start;
        }
        @media (max-width: 1050px) {
          .search-container {
            grid-template-columns: 1fr;
            gap: var(--space-md);
          }
          .search-sidebar-desktop {
            display: none !important;
          }
          .filter-toggle-mobile {
            display: flex !important;
          }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
      `}</style>
    </div>
  )
}

// Extraído para reutilizar en móvil y desktop
function SearchFiltersContent({ minScore, setMinScore, limit, setLimit, showInfo, setShowInfo }: any) {
  const { t } = useTranslation()
  return (
    <div style={{
      backgroundColor: 'var(--color-surface-card)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      padding: 'var(--space-md)',
      boxShadow: 'var(--shadow-sm)',
      position: 'relative'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 'var(--space-md)' }}>
        <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
          {t('search_params')}
        </p>
        <button 
          onMouseEnter={() => setShowInfo(true)}
          onMouseLeave={() => setShowInfo(false)}
          onClick={() => setShowInfo(!showInfo)}
          style={{ 
            background: 'none', border: 'none', padding: 0, 
            cursor: 'help', color: 'var(--color-primary)', fontSize: 12, lineHeight: 1 
          }}
        >
          ⓘ
        </button>
      </div>

      <AnimatePresence>
        {showInfo && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            style={{
              position: 'absolute', top: 40, left: 'var(--space-md)', right: 'var(--space-md)',
              backgroundColor: 'var(--color-canvas)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 'var(--rounded-md)',
              padding: 'var(--space-sm)',
              boxShadow: 'var(--shadow-lg)',
              zIndex: 100,
            }}
          >
            <p className="text-label-sm" style={{ color: 'var(--color-ink)', marginBottom: 6, fontSize: 11 }}>{t('how_it_works')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <p className="text-eyebrow" style={{ fontSize: 7, color: 'var(--color-primary)', marginBottom: 2 }}>{t('similarity')}</p>
                <p className="text-body-xs" style={{ color: 'var(--color-muted)', lineHeight: 1.3, fontSize: 10 }}>
                  {t('similarity_help')}
                </p>
              </div>
              <div>
                <p className="text-eyebrow" style={{ fontSize: 7, color: 'var(--color-primary)', marginBottom: 2 }}>{t('max_results')}</p>
                <p className="text-body-xs" style={{ color: 'var(--color-muted)', lineHeight: 1.3, fontSize: 10 }}>
                  {t('max_results_help')}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        <div>
          <label className="label" style={{ fontSize: 11, marginBottom: 8, display: 'block' }}>
            {t('min_similarity')}: <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-primary)', fontWeight: 700 }}>{Math.round(minScore * 100)}%</span>
          </label>
          <input
            type="range" min={10} max={80} value={Math.round(minScore * 100)}
            onChange={e => setMinScore(Number(e.target.value) / 100)}
            style={{ width: '100%', accentColor: 'var(--color-primary)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
            <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted-soft)' }}>10%</span>
            <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted-soft)' }}>80%</span>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--color-hairline-soft)', paddingTop: 'var(--space-md)' }}>
          <label className="label" style={{ fontSize: 11, marginBottom: 8, display: 'block' }}>
            {t('max_results')}: <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-primary)', fontWeight: 700 }}>{limit}</span>
          </label>
          <input
            type="range" min={5} max={50} step={5} value={limit}
            onChange={e => setLimit(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--color-primary)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
            <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted-soft)' }}>5</span>
            <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted-soft)' }}>50</span>
          </div>
        </div>
      </div>
    </div>
  )
}
