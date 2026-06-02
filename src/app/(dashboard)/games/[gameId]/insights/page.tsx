'use client'

import { useState, useCallback, use } from 'react'
import { useQuery } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useTranslation } from '@/lib/i18n/LocalizationContext'
import { translateLabel, ANALYTIC_LABELS } from '@/lib/labels'

import { Sparkles, BarChart2, MessageSquare, ChevronDown, ChevronUp, Sliders } from 'lucide-react'



export default function InsightsPage({ params: paramsPromise }: { params: Promise<{ gameId: string }> }) {
  const params = use(paramsPromise)
  const { isLoaded, isSignedIn } = useAuth()
  const game = useQuery(api.games.getGame, isLoaded && isSignedIn ? { gameId: params.gameId as any } : 'skip')
  const { t, language } = useTranslation()

  const [clusters, setClusters] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [hasAnalyzed, setHasAnalyzed] = useState(false)
  const [labelFilter, setLabelFilter] = useState('')
  const [similarity, setSimilarity] = useState(55) // 55% por defecto para el espacio calibrado
  const [minSamples, setMinSamples] = useState(3)
  const [targetMaxSize, setTargetMaxSize] = useState(30)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async () => {
    if (!game) return
    setLoading(true)
    setError(null)
    setHasAnalyzed(true)
    try {
      // Mapear matemáticamente el porcentaje de similitud coseno al radio DBSCAN en espacio euclidiano
      const mappedEps = Math.sqrt(2 * (1 - similarity / 100))
      
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: params.gameId,
          labelFilter: labelFilter || undefined,
          eps: mappedEps,
          minSamples,
          targetMaxSize,
        }),
      })
      
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.error || 'Error en motor de clustering')
      }
      
      const data = await res.json()
      setClusters(data.clusters ?? [])
    } catch (err: any) {
      console.error(err)
      setError(err?.message || 'Error al calcular grupos semánticos')
    } finally {
      setLoading(false)
    }
  }, [game, params.gameId, labelFilter, similarity, minSamples])

  if (!game) {
    return (
      <div style={{ padding: 'var(--space-xl)', display: 'flex', justifyContent: 'center', color: 'var(--color-muted)' }}>
        {t('loading')}
      </div>
    )
  }

  return (
    <div style={{
      maxWidth: 1200,
      margin: '0 auto',
      padding: 'var(--space-md) var(--space-lg) var(--space-xxl) var(--space-lg)',
      animation: 'fadeIn 0.3s var(--ease-out)',
    }}>
      {/* Header de la sección */}
      <header style={{ marginBottom: 'var(--space-xl)' }}>
        <h1 className="text-display-sm" style={{ color: 'var(--color-ink)', marginBottom: 'var(--space-xs)', fontWeight: 400 }}>
          {t('insights')}
        </h1>
        <p className="text-body-md" style={{ color: 'var(--color-muted)', maxWidth: 700 }}>
          {t('insights_desc')}
        </p>
      </header>

      {/* Controles del clustering */}
      <section style={{
        backgroundColor: 'var(--color-surface-soft)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        padding: 'var(--space-md) var(--space-lg)',
        marginBottom: 'var(--space-xl)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 'var(--space-sm)' }}>
          <Sliders size={14} style={{ color: 'var(--color-muted)' }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted)', letterSpacing: '0.8px' }}>
            {t('semantic_analysis_config')}
          </span>
        </div>

        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-lg)',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          {/* Filtro de etiqueta */}
          <div style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-ink)' }}>
              {t('label')}
            </label>
            <select
              value={labelFilter}
              onChange={e => setLabelFilter(e.target.value)}
              className="input"
              style={{
                cursor: 'pointer',
                paddingRight: '2rem',
                appearance: 'none',
                background: 'var(--color-canvas) url("data:image/svg+xml,%3csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 20 20\'%3e%3cpath stroke=\'%236c6a64\' stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'1.5\' d=\'M6 8l4 4 4-4\'/%3e%3c/svg%3e") no-repeat right 0.75rem center/1rem',
              }}
            >
              <option value="">{t('all_labels')}</option>
              {ANALYTIC_LABELS.map(l => (
                <option key={l} value={l}>
                  {translateLabel(l, language)}
                </option>
              ))}
            </select>
          </div>

          {/* Umbral de similitud semántica */}
          <div style={{ flex: '2 1 250px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 500, color: 'var(--color-ink)' }}>
              <span>{t('min_similarity')}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--color-primary)' }}>
                {similarity}%
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={99}
              step={1}
              value={similarity}
              onChange={e => setSimilarity(+e.target.value)}
              style={{
                width: '100%',
                accentColor: 'var(--color-primary)',
                height: 6,
                borderRadius: 3,
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </div>

          {/* Tamaño mínimo del grupo (minSamples) */}
          <div style={{ flex: '2 1 200px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 500, color: 'var(--color-ink)' }}>
              <span>{t('min_group_size')}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--color-primary)' }}>
                {minSamples} {language === 'en' ? t('comments') : t('opinions')}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              step={1}
              value={minSamples}
              onChange={e => setMinSamples(+e.target.value)}
              style={{
                width: '100%',
                accentColor: 'var(--color-primary)',
                height: 6,
                borderRadius: 3,
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </div>

          {/* Tamaño objetivo de grupo (targetMaxSize) */}
          <div style={{ flex: '2 1 200px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 500, color: 'var(--color-ink)' }}>
              <span>{t('target_group_size')}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--color-primary)' }}>
                {targetMaxSize} {language === 'en' ? t('comments') : t('opinions')}
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={60}
              step={5}
              value={targetMaxSize}
              onChange={e => setTargetMaxSize(+e.target.value)}
              style={{
                width: '100%',
                accentColor: 'var(--color-primary)',
                height: 6,
                borderRadius: 3,
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </div>

          {/* Botón de análisis */}
          <button
            onClick={run}
            disabled={loading}
            className="btn btn-primary"
            style={{
              padding: '10px 24px',
              height: 40,
              fontSize: 14,
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              minWidth: 140,
            }}
          >
            {loading ? (
              <>
                <span className="spinner-mini" style={{
                  display: 'inline-block',
                  width: 14,
                  height: 14,
                  border: '2px solid rgba(255,255,255,0.25)',
                  borderTopColor: 'white',
                  borderRadius: '50%',
                  animation: 'spin 0.7s linear infinite',
                }} />
                {t('analyzing')}
              </>
            ) : (
              <>
                <BarChart2 size={16} />
                {t('analyze')}
              </>
            )}
          </button>
        </div>
      </section>

      {/* Mensaje de Error */}
      {error && (
        <div style={{
          backgroundColor: 'rgba(198,69,69,0.08)',
          border: '1px solid rgba(198,69,69,0.2)',
          borderRadius: 'var(--rounded-md)',
          padding: 'var(--space-md)',
          color: 'var(--color-error)',
          fontSize: 14,
          marginBottom: 'var(--space-lg)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: 'var(--color-error)' }} />
          <span>{error}</span>
        </div>
      )}

      {/* Resultados del agrupamiento */}
      <section style={{ marginTop: 'var(--space-lg)' }}>
        {loading ? (
          /* Esqueleto de carga premium */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{
                backgroundColor: 'var(--color-surface-soft)',
                border: '1px solid var(--color-hairline-soft)',
                borderRadius: 'var(--rounded-lg)',
                padding: 'var(--space-lg)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                opacity: 0.7,
                animation: 'pulse 1.5s ease-in-out infinite',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div style={{ width: 80, height: 16, backgroundColor: 'var(--color-hairline)', borderRadius: 2 }} />
                  <div style={{ width: 140, height: 16, backgroundColor: 'var(--color-hairline)', borderRadius: 2 }} />
                </div>
                <div style={{ width: '85%', height: 24, backgroundColor: 'var(--color-hairline)', borderRadius: 2, marginTop: 8 }} />
                <div style={{ width: '60%', height: 18, backgroundColor: 'var(--color-hairline)', borderRadius: 2 }} />
              </div>
            ))}
          </div>
        ) : clusters.length === 0 ? (
          /* Estado vacío */
          <div style={{
            border: '2px dashed var(--color-hairline)',
            borderRadius: 'var(--rounded-xl)',
            padding: 'var(--space-xxl) var(--space-lg)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'var(--space-sm)',
            backgroundColor: 'transparent',
            minHeight: 280,
          }}>
            <div style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              backgroundColor: 'var(--color-surface-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary)',
              marginBottom: 'var(--space-xs)',
              border: '1px solid var(--color-hairline)',
            }}>
              <Sparkles size={24} />
            </div>
             <h3 className="text-title-md" style={{ color: 'var(--color-ink)', fontWeight: 500 }}>
              {hasAnalyzed 
                ? t('no_clusters_detected')
                : t('semantic_topic_detection')}
            </h3>
            <p className="text-body-sm" style={{ color: 'var(--color-muted)', maxWidth: 460 }}>
              {hasAnalyzed 
                ? (language === 'en' 
                    ? t('adjust_cluster_params') 
                    : t('adjust_cluster_params'))
                : t('no_clusters_yet')
              }
            </p>
            {!hasAnalyzed && (
              <button onClick={run} className="btn btn-secondary btn-sm" style={{ marginTop: 'var(--space-xs)', fontFamily: 'var(--font-mono)' }}>
                {t('analyze')}
              </button>
            )}
          </div>
        ) : (
          /* Listado de clusters */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            {clusters.map((cluster, i) => (
              <ClusterCard 
                key={cluster.cluster_id ?? i} 
                cluster={cluster} 
                rank={i + 1} 
                language={language}
              />
            ))}
          </div>
        )}
      </section>

      {/* Estilos CSS locales simulados via React */}
      <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 0.3; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}

function ClusterCard({ cluster, rank, language }: { cluster: any; rank: number; language: 'es' | 'en' }) {
  const [expanded, setExpanded] = useState(false)
  const { t } = useTranslation()

  return (
    <article 
      style={{
        backgroundColor: 'var(--color-canvas)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 'var(--rounded-lg)',
        overflow: 'hidden',
        transition: 'border-color var(--transition-fast), transform var(--transition-fast), box-shadow var(--transition-fast)',
        boxShadow: expanded ? '0 4px 20px rgba(0,0,0,0.02)' : 'none',
      }}
      className="insight-card"
    >
      <div style={{ padding: 'var(--space-md) var(--space-lg)' }}>
        {/* Cabecera del cluster */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'flex-start',
          gap: 'var(--space-md)',
          flexWrap: 'wrap',
          marginBottom: 'var(--space-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
            <span style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--color-primary)',
              backgroundColor: 'var(--color-surface-soft)',
              padding: '2px 8px',
              borderRadius: 'var(--rounded-sm)',
              border: '1px solid var(--color-hairline)',
            }}>
              #{rank}
            </span>
            {cluster.parent_id && (
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                fontWeight: 700,
                textTransform: 'uppercase',
                color: 'var(--color-muted)',
                backgroundColor: 'var(--color-surface-soft)',
                padding: '2px 6px',
                borderRadius: 'var(--rounded-sm)',
                border: '1px dashed var(--color-hairline)',
              }}>
                {t('subtopic')}
              </span>
            )}
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={13} style={{ color: 'var(--color-muted-soft)' }} />
              <strong>{cluster.size}</strong> {t('similar_comments')}
            </span>
          </div>

          {/* Tags de etiquetas frecuentes */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {cluster.labels.map((l: string) => (
              <span 
                key={l} 
                className={`badge badge-${l.toLowerCase()}`}
                style={{ fontSize: 10, letterSpacing: '0.3px', fontWeight: 600 }}
              >
                {translateLabel(l, language)}
              </span>
            ))}
          </div>
        </div>

        {/* Frase representante (Centroide) */}
        <p className="text-title-md" style={{
          color: 'var(--color-ink)',
          lineHeight: 1.45,
          fontWeight: 400,
          fontStyle: 'italic',
          paddingLeft: 'var(--space-sm)',
          borderLeft: '2px solid var(--color-primary)',
          margin: 'var(--space-md) 0 var(--space-sm) 0',
        }}>
          "{cluster.centroid_text}"
        </p>

        {/* Acciones de expansión */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-md)' }}>
          <button
            onClick={() => setExpanded(!expanded)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-primary)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '6px 12px',
              borderRadius: 'var(--rounded-sm)',
              transition: 'background-color var(--transition-fast)',
            }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--color-surface-soft)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            {expanded ? (
              <>
                {t('hide_examples')}
                <ChevronUp size={14} />
              </>
            ) : (
              <>
                {t('show_examples')} ({cluster.examples?.length ?? 0})
                <ChevronDown size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Lista de ejemplos (Desplegable) */}
      {expanded && cluster.examples && (
        <div style={{
          borderTop: '1px solid var(--color-hairline-soft)',
          backgroundColor: 'var(--color-surface-soft)',
          padding: 'var(--space-md) var(--space-lg)',
          animation: 'fadeIn 0.2s var(--ease-out)',
        }}>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {cluster.examples.map((ex: any, j: number) => (
              <li 
                key={j} 
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 'var(--space-md)',
                  fontSize: 14,
                  color: 'var(--color-body-strong)',
                  backgroundColor: 'var(--color-canvas)',
                  border: '1px solid var(--color-hairline-soft)',
                  borderRadius: 'var(--rounded-md)',
                  padding: 'var(--space-sm) var(--space-md)',
                  lineHeight: 1.5,
                }}
              >
                {/* Score de similitud semántica */}
                <span style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--color-success)',
                  backgroundColor: 'rgba(93,184,114,0.08)',
                  padding: '2px 6px',
                  borderRadius: 'var(--rounded-sm)',
                  border: '1px solid rgba(93,184,114,0.15)',
                  flexShrink: 0,
                  marginTop: 2,
                }}>
                  {Math.round(ex.score * 100)}%
                </span>
                <span style={{ flex: 1 }}>{ex.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}
