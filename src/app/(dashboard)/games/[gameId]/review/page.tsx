'use client'

import { useState } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams } from 'next/navigation'
import { HighlightedText } from '@/components/HighlightedText'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'

import { translateLabel, isLowConfidence } from '@/lib/labels'

// ─── Constantes ───────────────────────────────────────────────────────────────

const ALL_LABELS = ['Bug', 'Balance', 'Crítica', 'Sugerencia', 'Aprecio', 'Rendimiento', 'Junk'] as const
type Label = typeof ALL_LABELS[number]

const SOURCE_COLORS: Record<string, string> = {
  discord: '#5865f2',
  steam: '#1a9fff',
  reddit: '#e05a1a',
}

const LABEL_COLORS: Record<string, string> = {
  Bug: '#c64545', Balance: '#d4a017', Crítica: '#6c6a64',
  Sugerencia: '#5db8a6', Aprecio: '#5db872', Rendimiento: '#cc785c',
  Junk: '#8e8b82',
  // Fallbacks
  Criticism: '#6c6a64', Suggestion: '#5db8a6', Appreciation: '#5db872', Performance: '#cc785c',
}

// ... rest of icons ...

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconCheck({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M2.5 7l3.5 3.5L11.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconSkip({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <path d="M5 3l5 4-5 4M9 7h-8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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

function IconThumbUp({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
    </svg>
  )
}

function IconThumbDown({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3" />
    </svg>
  )
}

// ─── Confidence ring ──────────────────────────────────────────────────────────

function ConfRing({ value, size = 44 }: { value: number; size?: number }) {
  const pct = Math.round(value * 100)
  const color = pct >= 70 ? 'var(--color-success)' : pct >= 50 ? 'var(--color-warning)' : 'var(--color-error)'
  return (
    <div style={{
      width: size, height: size,
      borderRadius: '50%',
      border: `2px solid ${color}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
      backgroundColor: `${color}10`,
    }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color }}>
        {pct}%
      </span>
    </div>
  )
}

// ─── Chunks panel en detalle ──────────────────────────────────────────────────

function ChunkDetail({ messageId }: { messageId: string }) {
  const chunks = useQuery(api.messages.getChunksForMessage, { messageId: messageId as any })

  if (!chunks) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={'skel-' + i} className="skeleton" style={{ height: 80, borderRadius: 'var(--rounded-md)' }} />
        ))}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
      {chunks.map((chunk, i) => {
        const needsReview = isLowConfidence(chunk.confidence_scores)
        const scores = Object.values(chunk.confidence_scores).filter((v): v is number => v !== undefined)
        const maxConf = scores.length > 0 ? Math.max(...scores) : 0

        return (
          <div key={chunk._id} style={{
            backgroundColor: needsReview ? 'rgba(212,160,23,0.06)' : 'var(--color-surface-soft)',
            border: `1px solid ${needsReview ? 'rgba(212,160,23,0.3)' : 'var(--color-hairline-soft)'}`,
            borderRadius: 'var(--rounded-md)',
            padding: 'var(--space-sm) var(--space-md)',
            display: 'flex', gap: 'var(--space-md)', alignItems: 'flex-start',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {needsReview && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                  <span style={{ color: 'var(--color-warning)' }}><IconWarning /></span>
                  <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-warning)' }}>
                    Confianza baja — requiere revisión
                  </span>
                </div>
              )}
              <p className="text-body-sm" style={{ color: 'var(--color-body-strong)', lineHeight: 1.55, marginBottom: 'var(--space-xs)' }}>
                {chunk.chunk_text}
              </p>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {chunk.labels.map((l: string) => (
                  <span key={l} className={`badge badge-${l.toLowerCase()}`} style={{ fontSize: 9 }}>
                    {translateLabel(l)}
                  </span>
                ))}
                {Object.entries(chunk.confidence_scores)
                  .filter(([, score]) => typeof score === 'number')
                  .sort(([, a], [, b]) => (b as number) - (a as number))
                  .slice(0, 3)
                  .map(([label, score]) => (
                    <span key={label} className="text-eyebrow" style={{
                      fontSize: 9, color: LABEL_COLORS[translateLabel(label)] ?? 'var(--color-muted)',
                      padding: '1px 4px',
                      backgroundColor: `${LABEL_COLORS[translateLabel(label)] ?? '#888'}15`,
                      borderRadius: 'var(--rounded-sm)',
                    }}>
                      {translateLabel(label)} {Math.round((score as number) * 100)}%
                    </span>
                  ))}
              </div>
            </div>
            <ConfRing value={maxConf} size={40} />
          </div>
        )
      })}
    </div>
  )
}

// ─── Label checkbox ───────────────────────────────────────────────────────────

function LabelCheckbox({ label, checked, onChange }: {
  label: Label
  checked: boolean
  onChange: (v: boolean) => void
}) {
  const color = LABEL_COLORS[label]
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', cursor: 'pointer' }}>
      <div
        onClick={() => onChange(!checked)}
        style={{
          width: 18, height: 18,
          border: `2px solid ${checked ? color : 'var(--color-hairline)'}`,
          borderRadius: 3,
          backgroundColor: checked ? `${color}20` : 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, transition: 'all var(--transition-fast)', cursor: 'pointer',
        }}
      >
        {checked && <span style={{ color }}><IconCheck size={11} /></span>}
      </div>
      <span className="text-body-sm" style={{ color: checked ? 'var(--color-body-strong)' : 'var(--color-muted)' }}>
        {label}
      </span>
    </label>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function ReviewPage() {
  const params = useParams()
  const gameId = params.gameId as string

  const { isLoaded, isSignedIn } = useAuth()
  const games = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game = games?.find(g => g._id === gameId)

  // Cola de mensajes con baja confianza — query específica según §4.7
  // Si el backend aún no tiene listLowConfidence, usar listMessages como fallback:
  // api.messages.listMessages con { game_id, low_confidence: true }
  const result = useQuery(
    api.messages.listLowConfidence,
    game ? { game_id: game.numeric_id } : 'skip'
  )
  const messages = result?.items

  const labelMessage = useMutation(api.messages.labelMessage)
  const discardMessage = useMutation(api.messages.discardMessage)
  const markAsJunk = useMutation(api.messages.markAsJunk)
  
  const [discarding, setDiscarding] = useState(false)
  const [junking, setJunking] = useState(false)

  // Estado de la UI
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [humanLabels, setHumanLabels] = useState<Set<Label>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [reviewed, setReviewed] = useState(0)

  const queue = messages ?? []
  const total = queue.length
  const current = queue[selectedIdx]

  function toggleLabel(l: Label) {
    setHumanLabels(prev => {
      const next = new Set(prev)
      next.has(l) ? next.delete(l) : next.add(l)
      return next
    })
  }

  async function handleConfirm() {
    if (!current || humanLabels.size === 0) return
    setSubmitting(true)
    try {
      await labelMessage({
        messageId: current._id,
        human_labels: [...humanLabels],
      })
      setReviewed(r => r + 1)
      setHumanLabels(new Set())
      setSelectedIdx(idx => Math.min(idx, total - 2))
    } catch (e) {
      console.error('Error al etiquetar:', e)
    } finally {
      setSubmitting(false)
    }
  }

  function handleSkip() {
    setHumanLabels(new Set())
    setSelectedIdx(idx => (idx + 1) % total)
  }

  async function handleDiscard() {
    if (!current) return
    setDiscarding(true)
    try {
      await discardMessage({ messageId: current._id })
      setReviewed(r => r + 1)
      setHumanLabels(new Set())
      setSelectedIdx(idx => Math.min(idx, total - 2))
    } catch (e) {
      console.error('Error al descartar:', e)
    } finally {
      setDiscarding(false)
    }
  }

  async function handleJunk() {
    if (!current) return
    setJunking(true)
    try {
      await markAsJunk({ messageId: current._id })
      setReviewed(r => r + 1)
      setHumanLabels(new Set())
      setSelectedIdx(idx => Math.min(idx, total - 2))
    } catch (e) {
      console.error('Error al marcar como basura:', e)
    } finally {
      setJunking(false)
    }
  }
  // ── Empty state ───────────────────────────────────────────────────────────

  if (messages !== undefined && queue.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: 'var(--space-section)',
        backgroundColor: 'var(--color-surface-soft)',
        border: '1px dashed var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        textAlign: 'center', gap: 'var(--space-md)',
      }}>
        <div style={{
          width: 48, height: 48,
          backgroundColor: 'rgba(93,184,114,0.1)',
          border: '1px solid rgba(93,184,114,0.25)',
          borderRadius: 'var(--rounded-lg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--color-success)',
        }}>
          <IconCheck size={20} />
        </div>
        <div>
          <p className="text-title-sm" style={{ color: 'var(--color-ink)', marginBottom: 4 }}>
            Cola vacía — todo revisado
          </p>
          <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
            No hay mensajes pendientes de revisión en este momento.
          </p>
        </div>
        {reviewed > 0 && (
          <span className="badge badge-success">
            {reviewed} revisados en esta sesión
          </span>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>

      {/* ── Header con progreso ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
        <div>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
            Cola de revisión humana
          </p>
          <h2 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
            {messages ? `${total} mensajes pendientes` : 'Cargando…'}
          </h2>
        </div>
        {reviewed > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <span className="badge badge-success">{reviewed} revisados</span>
            <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>en esta sesión</span>
          </div>
        )}
      </div>

      {/* ── Barra de progreso ── */}
      {total > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)' }}>
              Progreso de sesión
            </span>
            <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)' }}>
              {reviewed}/{total}
            </span>
          </div>
          <div style={{ height: 3, backgroundColor: 'var(--color-hairline)', borderRadius: 2 }}>
            <div style={{
              height: '100%',
              width: `${(reviewed / total) * 100}%`,
              backgroundColor: 'var(--color-primary)',
              borderRadius: 2,
              transition: 'width 300ms ease',
            }} />
          </div>
        </div>
      )}

      {/* ── Layout de dos paneles ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '320px 1fr',
        gap: 'var(--space-lg)',
        alignItems: 'start',
        minHeight: '600px',
        // Expandirse de forma fluida para aprovechar el monitor en modo focus
        width: '100%',
        maxWidth: '1800px',
        margin: '0 auto',
      }}>

        {/* Panel izquierdo: lista de cola */}
        <div style={{
          backgroundColor: 'var(--color-surface-soft)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}>
          <div style={{
            padding: 'var(--space-sm) var(--space-md)',
            borderBottom: '1px solid var(--color-hairline)',
          }}>
            <p className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
              {total} en cola · baja confianza
            </p>
          </div>

          <div style={{ overflowY: 'auto', maxHeight: 560 }}>
            {!messages ? (
              <div style={{ padding: 'var(--space-lg)' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={'skel-' + i} style={{ marginBottom: 'var(--space-sm)' }}>
                    <div className="skeleton" style={{ height: 60, borderRadius: 'var(--rounded-md)' }} />
                  </div>
                ))}
              </div>
            ) : (
              queue.map((msg, idx) => {
                const isSelected = idx === selectedIdx
                return (
                  <button
                    key={msg._id}
                    onClick={() => { setSelectedIdx(idx); setHumanLabels(new Set()) }}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left',
                      padding: 'var(--space-sm) var(--space-md)',
                      backgroundColor: isSelected ? 'var(--color-surface-card)' : 'transparent',
                      cursor: 'pointer',
                      border: 'none',
                      borderBottom: '1px solid var(--color-hairline-soft)',
                      borderLeft: `3px solid ${isSelected ? 'var(--color-primary)' : 'transparent'}`,
                      transition: 'background-color var(--transition-fast)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{
                        fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
                        textTransform: 'uppercase', letterSpacing: '0.6px',
                        color: SOURCE_COLORS[msg.source_type] ?? 'var(--color-muted)',
                      }}>
                        {msg.source_type}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--color-warning)' }}>
                        <IconWarning size={9} />
                        <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-warning)' }}>
                          baja conf.
                        </span>
                      </span>
                    </div>
                    <p className="text-body-sm" style={{
                      color: isSelected ? 'var(--color-body-strong)' : 'var(--color-body)',
                      fontSize: 12, lineHeight: 1.4,
                      overflow: 'hidden', display: '-webkit-box',
                      WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                    }}>
                      {msg.text}
                    </p>
                    <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginTop: 4 }}>
                      {formatDistanceToNow(new Date(msg.timestamp * 1000), { addSuffix: true, locale: es })}
                    </p>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Panel derecho: detalle + anotación */}
        {current ? (
          <div style={{
            backgroundColor: 'var(--color-canvas)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 'var(--rounded-lg)',
            overflow: 'hidden',
            display: 'flex', flexDirection: 'column',
          }}>
            {/* Header del mensaje */}
            <div style={{
              padding: 'var(--space-md) var(--space-lg)',
              borderBottom: '1px solid var(--color-hairline)',
              backgroundColor: 'var(--color-surface-soft)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  textTransform: 'uppercase',
                  color: SOURCE_COLORS[current.source_type] ?? 'var(--color-muted)',
                }}>
                  {current.source_type}
                </span>
                <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
                  {formatDistanceToNow(new Date(current.timestamp * 1000), { addSuffix: true, locale: es })}
                </span>
                {current.labels?.map((label: string) => (
                  <span key={label} className={`badge badge-${label.toLowerCase()}`} style={{ fontSize: 9 }}>
                    {label}
                  </span>
                ))}
              </div>
              <span className="badge badge-warning" style={{ fontSize: 9 }}>Confianza baja</span>
            </div>

            <div style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)', overflowY: 'auto' }}>
              {/* Texto completo */}
              <div>
                <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-sm)' }}>
                  Mensaje original
                </p>
                <div style={{
                  backgroundColor: 'var(--color-surface-soft)',
                  border: '1px solid var(--color-hairline)',
                  borderRadius: 'var(--rounded-md)',
                  padding: 'var(--space-md) var(--space-lg)',
                }}>
                  <div className="text-body-sm" style={{ color: 'var(--color-body-strong)' }}>
                    <HighlightedText 
                      messageId={current._id} 
                      fullText={current.text} 
                      isExpanded={true}
                      highlightLowConfidence={true}
                    />
                  </div>
                </div>
              </div>


              {/* Metadatos Steam */}
              {current.source_type === 'steam' && (
                <div style={{ display: 'flex', gap: 'var(--space-lg)', flexWrap: 'wrap' }}>
                  {current.recommended !== undefined && (
                    <div>
                      <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>Recomendación</p>
                      <span 
                        className={`badge badge-${current.recommended ? 'success' : 'error'}`}
                        style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: 6,
                          padding: '2px 12px',
                          fontSize: 11,
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          borderRadius: 'var(--rounded-full)',
                          borderWidth: '1.5px',
                          backgroundColor: current.recommended ? 'rgba(45,122,68,0.12)' : 'rgba(165,57,57,0.1)',
                          color: current.recommended ? '#2d7a44' : '#a53939',
                          borderColor: current.recommended ? 'rgba(45,122,68,0.4)' : 'rgba(165,57,57,0.4)',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                        }}
                      >
                        {current.recommended ? <IconThumbUp size={12} /> : <IconThumbDown size={12} />}
                        {current.recommended ? 'Recomendado' : 'No recomendado'}
                      </span>
                    </div>
                  )}
                  {current.hours_played != null && (
                    <div>
                      <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted)', marginBottom: 3 }}>Horas jugadas</p>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--color-body-strong)' }}>
                        {current.hours_played.toLocaleString('es')}h
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Chunks con scores */}
              <div>
                <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-sm)' }}>
                  Análisis del pipeline
                </p>
                <ChunkDetail messageId={current._id} />
              </div>

              {/* Anotación manual */}
              <div style={{
                borderTop: '1px solid var(--color-hairline)',
                paddingTop: 'var(--space-lg)',
              }}>
                <p className="text-title-sm" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)' }}>
                  Anotación manual
                </p>
                <p className="text-body-sm" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-md)' }}>
                  Selecciona las etiquetas correctas para este mensaje. Estas correcciones entrenan el modelo.
                </p>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                  gap: 'var(--space-sm)',
                  marginBottom: 'var(--space-lg)',
                }}>
                  {ALL_LABELS.map(l => (
                    <LabelCheckbox
                      key={l} label={l}
                      checked={humanLabels.has(l)}
                      onChange={() => toggleLabel(l)}
                    />
                  ))}
                </div>

                {/* Acción */}
                {/* Acción */}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  paddingTop: 'var(--space-md)',
                  borderTop: '1px solid var(--color-hairline)',
                }}>
                  <button
                    onClick={handleSkip}
                    className="btn btn-ghost"
                    style={{ color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}
                  >
                    <IconSkip size={13} />
                    Saltar
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                    <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 10 }}>
                      {selectedIdx + 1} / {total}
                    </span>
                    <button
                      onClick={handleDiscard}
                      className="btn btn-ghost"
                      disabled={discarding || submitting || junking}
                      style={{ color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}
                    >
                      Descartar
                    </button>
                    <button
                      onClick={handleJunk}
                      className="btn btn-ghost"
                      disabled={discarding || submitting || junking}
                      style={{ color: 'var(--color-error)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}
                    >
                      {junking ? (
                         <span style={{
                          width: 14, height: 14,
                          border: '2px solid rgba(198,69,69,0.3)',
                          borderTopColor: 'var(--color-error)',
                          borderRadius: '50%',
                          animation: 'spin 0.7s linear infinite',
                          display: 'inline-block',
                        }} />
                      ) : 'Basura'}
                    </button>
                    <button
                      onClick={handleConfirm}
                      className="btn btn-primary"
                      disabled={submitting || humanLabels.size === 0 || junking}
                      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}
                    >
                      {submitting ? (
                        <span style={{
                          width: 14, height: 14,
                          border: '2px solid rgba(255,255,255,0.3)',
                          borderTopColor: 'white',
                          borderRadius: '50%',
                          animation: 'spin 0.7s linear infinite',
                          display: 'inline-block',
                        }} />
                      ) : (
                        <IconCheck size={13} />
                      )}
                      Confirmar y siguiente
                    </button>
                  </div>
                </div>         
              </div>          
            </div>         
          </div>            
        ) : (
        <div style={{
          backgroundColor: 'var(--color-surface-soft)',
          border: '1px dashed var(--color-hairline)',
          borderRadius: 'var(--rounded-lg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 'var(--space-section)',
        }}>
          <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
            Selecciona un mensaje de la cola para revisarlo
          </p>
        </div>
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div >
  )
}
