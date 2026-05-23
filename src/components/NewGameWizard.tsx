'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { getChannelHint } from '@/lib/channelHints'
import { ScraperSchedulePicker } from '@/components/ScraperSchedulePicker'
import { motion, AnimatePresence } from 'framer-motion'

// ─── Tipos ────────────────────────────────────────────────────────────────────

type Step = 1 | 2 | 3

type DiscordChannel = {
  channel_id: string
  channel_name: string
  enabled: boolean
  useNameAsContext: boolean
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSteam({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M7 0a7 7 0 0 0-7 7 7 7 0 0 0 .08 1.04l3.76 1.55a1.97 1.97 0 0 1 1.11-.34l1.67-2.42v-.03A2.63 2.63 0 1 1 9.25 9.3l-2.37 1.7c0 .04 0 .09.01.13a1.97 1.97 0 1 1-3.92-.22L.56 9.42A7 7 0 1 0 7 0Z" />
    </svg>
  )
}

function IconReddit({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M14 7a2 2 0 0 0-2-2 2 2 0 0 0-1.35.52C9.6 5 8.53 4.77 7.35 4.7l.6-2.82 1.94.41A1.2 1.2 0 1 0 11.1 1a1.2 1.2 0 0 0-1.15.87L7.7 1.44a.2.2 0 0 0-.24.15l-.68 3.14c-1.2.06-2.29.28-3.33.8A2 2 0 0 0 0 7a2 2 0 0 0 1.05 1.76A3.6 3.6 0 0 0 1 9.25C1 11.32 3.69 13 7 13s6-1.68 6-3.75a3.6 3.6 0 0 0-.05-.49A2 2 0 0 0 14 7Z" />
    </svg>
  )
}

function IconDiscord({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M11.86 2.4A11.54 11.54 0 0 0 9.01 1.5a.04.04 0 0 0-.05.02 8.06 8.06 0 0 0-.35.73 10.65 10.65 0 0 0-3.22 0 7.43 7.43 0 0 0-.36-.73.04.04 0 0 0-.05-.02A11.5 11.5 0 0 0 2.14 2.4a.04.04 0 0 0-.02.02C.31 5.1-.18 7.7.06 10.28a.05.05 0 0 0 .02.03 11.6 11.6 0 0 0 3.5 1.77.05.05 0 0 0 .05-.02c.27-.37.51-.76.72-1.17a.04.04 0 0 0-.02-.06 7.64 7.64 0 0 1-1.1-.52.04.04 0 0 1 0-.07l.22-.17a.04.04 0 0 1 .05 0c2.3 1.05 4.8 1.05 7.07 0a.04.04 0 0 1 .05 0l.22.17a.04.04 0 0 1 0 .07 7.2 7.2 0 0 1-1.1.52.04.04 0 0 0-.02.06c.21.41.46.8.72 1.17a.05.05 0 0 0 .05.02 11.55 11.55 0 0 0 3.5-1.77.05.05 0 0 0 .03-.03c.29-2.99-.49-5.58-2.06-7.86Z" />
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

// ─── Toggle ───────────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, disabled }: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      role="switch" aria-checked={checked} disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: 36, height: 20, borderRadius: 10,
        backgroundColor: checked ? 'var(--color-primary)' : 'var(--color-hairline)',
        border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative', transition: 'background-color var(--transition-fast)', flexShrink: 0,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%', backgroundColor: 'white',
        transition: 'left var(--transition-fast)',
      }} />
    </button>
  )
}

// ─── Barra de pasos ───────────────────────────────────────────────────────────

function StepBar({ current }: { current: Step }) {
  const steps = [
    { n: 1, label: 'Información' },
    { n: 2, label: 'Plataformas' },
    { n: 3, label: 'Discord' },
  ]
  return (
    <div className="step-bar" style={{ display: 'flex', gap: 0, marginBottom: 'var(--space-xl)' }}>
      {steps.map(({ n, label }, i) => {
        const done = n < current
        const active = n === current
        return (
          <div key={n} style={{ display: 'flex', alignItems: 'center', flex: i < steps.length - 1 ? 1 : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', flexShrink: 0 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                backgroundColor: done ? 'var(--color-success)'
                  : active ? 'var(--color-primary)'
                    : 'var(--color-hairline)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: done || active ? 'white' : 'var(--color-muted)',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
                transition: 'background-color var(--transition-base)',
              }}>
                {done ? '✓' : n}
              </div>
              <span className="text-eyebrow step-label" style={{
                fontSize: 10,
                color: active ? 'var(--color-ink)' : done ? 'var(--color-muted)' : 'var(--color-muted-soft)',
              }}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div style={{
                flex: 1, height: 1, margin: '0 var(--space-sm)',
                backgroundColor: done ? 'var(--color-success)' : 'var(--color-hairline)',
                transition: 'background-color var(--transition-base)',
              }} />
            )}
          </div>
        )
      })}
      <style jsx>{`
        @media (max-width: 480px) {
          .step-label {
            display: none;
          }
          .step-bar {
            justify-content: center;
          }
        }
      `}</style>
    </div>
  )
}

// ─── Componente Principal ─────────────────────────────────────────────────────

export default function NewGameWizard({ hideHeader }: { hideHeader?: boolean }) {
  const router = useRouter()

  // ── Estado del wizard ──────────────────────────────────────────────────────
  const [step, setStep] = useState<Step>(1)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Paso 1
  const [name, setName] = useState('')

  // Paso 2
  const [steamEnabled, setSteamEnabled] = useState(false)
  const [steamId, setSteamId] = useState('')
  const [redditEnabled, setRedditEnabled] = useState(false)
  const [subreddit, setSubreddit] = useState('')
  const [discordEnabled, setDiscordEnabled] = useState(false)
  const [scraperStartHour, setScraperStartHour] = useState(9)

  // Paso 3 — canales Discord
  const [channels, setChannels] = useState<DiscordChannel[]>([])
  const [loadingChannels, setLoadingChannels] = useState(false)
  const [createdGameId, setCreatedGameId] = useState<string | null>(null)
  const [partialErrors, setPartialErrors] = useState<string[]>([])
  const [discordServers, setDiscordServers] = useState<Array<{
    guild_id: string
    name: string
    member_count?: number
  }>>([])
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null)

  // ── Paso 1 → 2 ────────────────────────────────────────────────────────────
  function handleStep1Next() {
    if (!name.trim()) return
    setStep(2)
  }

  // ── Paso 2 → crear juego (o paso 3 si Discord) ────────────────────────────
  async function handleStep2() {
    setSubmitting(true)
    setError(null)
    setPartialErrors([])
    
    try {
      const isUpdate = !!createdGameId
      const url = isUpdate ? `/api/games/${createdGameId}` : '/api/games'
      const method = isUpdate ? 'PATCH' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
          steam_enabled: steamEnabled,
          steam_app_ids: steamEnabled && steamId ? [Number(steamId)] : [],
          reddit_enabled: redditEnabled,
          reddit_subreddits: redditEnabled && subreddit ? [subreddit.replace(/^r\//, '')] : [],
          discord_enabled: discordEnabled,
          scraper_start_hour: scraperStartHour,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Error al procesar el juego')
        return
      }

      const { gameId, status, errors } = data
      const finalGameId = gameId || createdGameId
      
      if (!finalGameId) {
        setError('El servidor no devolvió un ID de juego. Inténtalo de nuevo.')
        return
      }
      setCreatedGameId(finalGameId)

      if ((status === 'created_with_errors' || status === 'updated_with_errors') && errors?.length) {
        setPartialErrors(errors)
        // B12: No avanzar si hay errores parciales en los scrapers
        return
      }

      if (discordEnabled) {
        await loadDiscordServers(finalGameId)
        setStep(3)
      } else {
        router.replace(`/games/${finalGameId}`)
        router.refresh()
      }
    } catch {
      setError('Error de red. Inténtalo de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  async function loadDiscordServers(gameId: string) {
    setLoadingChannels(true)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/servers`)
      if (!res.ok) return
      const data = await res.json()
      setDiscordServers(data.servers ?? [])
    } catch {
    } finally {
      setLoadingChannels(false)
    }
  }

  async function loadChannelsForServer(guildId: string) {
    if (!createdGameId) return
    setLoadingChannels(true)
    try {
      const res = await fetch(
        `/api/games/${createdGameId}/discord/servers/${guildId}/channels`
      )
      if (!res.ok) return
      const data = await res.json()
      setChannels((data.channels ?? []).map((ch: any) => ({
        channel_id: ch.channel_id,
        channel_name: ch.name,
        enabled: false,
        useNameAsContext: getChannelHint(ch.name).length > 0,
      })))
    } catch {
    } finally {
      setLoadingChannels(false)
    }
  }

  // ── Paso 3 — activar canales y finalizar ──────────────────────────────────
  async function handleFinish() {
    if (!createdGameId) return
    setSubmitting(true)
    setError(null)

    const enabledChannels = channels.filter(c => c.enabled)
    const results = await Promise.allSettled(
      enabledChannels.map(ch =>
        fetch(`/api/games/${createdGameId}/discord/channels`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel_id: ch.channel_id,
            use_name_as_context: ch.useNameAsContext,
          }),
        })
      )
    )

    const errors: string[] = []
    results.forEach((result, i) => {
      if (result.status === 'rejected' || (result.status === 'fulfilled' && !result.value.ok)) {
        errors.push(`#${enabledChannels[i].channel_name}`)
      }
    })

    setSubmitting(false)

    if (errors.length) {
      setPartialErrors(prev => [...prev, `Canales con error:${errors.join(', ')}`])
      await new Promise(resolve => setTimeout(resolve, 2500))
    }

    router.replace(`/games/${createdGameId}`)
    router.refresh()
  }

  function toggleChannel(channelId: string, field: 'enabled' | 'useNameAsContext', value: boolean) {
    setChannels(prev => prev.map(ch =>
      ch.channel_id === channelId ? { ...ch, [field]: value } : ch
    ))
  }

  return (
    <div style={{ maxWidth: hideHeader ? '100%' : 600, margin: hideHeader ? '0' : '0 auto' }}>
      {!hideHeader && (
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
            Nuevo juego
          </p>
          <h1 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>
            Añadir juego
          </h1>
        </div>
      )}

      <StepBar current={step} />

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}
          >
            <div>
              <label className="label">Nombre del juego</label>
              <input
                className="input"
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleStep1Next()}
                placeholder="Ej: Dota 2"
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <motion.button 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleStep1Next} 
                className="btn btn-primary" 
                disabled={!name.trim()}
              >
                Siguiente →
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}
          >
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="banner banner-error"
              >
                <span>⚠</span><span className="text-body-sm">{error}</span>
              </motion.div>
            )}

            {partialErrors.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  padding: 'var(--space-md)',
                  backgroundColor: 'rgba(198,69,69,0.05)',
                  border: '1px solid var(--color-error)',
                  borderRadius: 'var(--rounded-md)',
                  color: 'var(--color-error)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <IconWarning size={14} />
                  <span className="text-label-sm">El juego se creó, pero hubo errores en las plataformas:</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: 24, fontSize: 12 }}>
                  {partialErrors.map((err) => <li key={err}>{err}</li>)}
                </ul>
                <p style={{ fontSize: 11, marginTop: 4, opacity: 0.8 }}>
                  Corrige los datos abajo y pulsa "Reintentar" o finaliza para configurar Discord.
                </p>
                {createdGameId && (
                  <button 
                    onClick={() => {
                      if (discordEnabled) {
                        loadDiscordServers(createdGameId).then(() => setStep(3))
                      } else {
                        router.replace(`/games/${createdGameId}`)
                        router.refresh()
                      }
                    }}
                    className="btn btn-ghost"
                    style={{ fontSize: 11, color: 'var(--color-error)', textDecoration: 'underline', padding: 0, height: 'auto', alignSelf: 'flex-start', marginTop: 4 }}
                  >
                    Continuar de todas formas (el juego se creó con errores)
                  </button>
                )}
              </motion.div>
            )}
            
            {/* Steam */}
            <motion.div 
              layout
              style={{ border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-lg)', overflow: 'hidden' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-md) var(--space-lg)', backgroundColor: 'var(--color-surface-soft)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}><span style={{ color: '#1a9fff' }}><IconSteam /></span><span className="text-label-sm">Steam</span></div>
                <Toggle checked={steamEnabled} onChange={setSteamEnabled} />
              </div>
              <AnimatePresence>
                {steamEnabled && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div style={{ padding: 'var(--space-md) var(--space-lg)', borderTop: '1px solid var(--color-hairline-soft)' }}>
                      <label className="label" style={{ fontSize: 12 }}>App ID del juego en Steam</label>
                      <input className="input" value={steamId} onChange={e => setSteamId(e.target.value.replace(/\D/g, ''))} placeholder="Ej: 570 (Dota 2)" style={{ fontFamily: 'var(--font-mono)' }} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Reddit */}
            <motion.div 
              layout
              style={{ border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-lg)', overflow: 'hidden' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-md) var(--space-lg)', backgroundColor: 'var(--color-surface-soft)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}><span style={{ color: '#e05a1a' }}><IconReddit /></span><span className="text-label-sm">Reddit</span></div>
                <Toggle checked={redditEnabled} onChange={setRedditEnabled} />
              </div>
              <AnimatePresence>
                {redditEnabled && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div style={{ padding: 'var(--space-md) var(--space-lg)', borderTop: '1px solid var(--color-hairline-soft)' }}>
                      <label className="label" style={{ fontSize: 12 }}>Subreddit (sin r/)</label>
                      <input className="input" value={subreddit} onChange={e => setSubreddit(e.target.value.replace(/^r\//, ''))} placeholder="Ej: DotA2" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Discord */}
            <motion.div 
              layout
              style={{ border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-lg)', overflow: 'hidden' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-md) var(--space-lg)', backgroundColor: 'var(--color-surface-soft)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}><span style={{ color: '#5865f2' }}><IconDiscord /></span><span className="text-label-sm">Discord</span></div>
                <Toggle checked={discordEnabled} onChange={setDiscordEnabled} />
              </div>
            </motion.div>

            <motion.div layout style={{ border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-lg)', padding: 'var(--space-md) var(--space-lg)', backgroundColor: 'var(--color-surface-soft)' }}>
              <ScraperSchedulePicker value={scraperStartHour} onChange={setScraperStartHour} />
            </motion.div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'var(--space-sm)' }}>
              <button onClick={() => setStep(1)} className="btn btn-ghost" style={{ color: 'var(--color-muted)' }}>← Volver</button>
              <motion.button 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleStep2} 
                className="btn btn-primary" 
                disabled={submitting} 
                style={{ minWidth: 160 }}
              >
                {submitting ? 'Creando juego…' : discordEnabled ? 'Crear y configurar Discord →' : 'Crear juego'}
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-xl)', backgroundColor: 'var(--color-surface-soft)', border: '1px dashed var(--color-hairline)', borderRadius: 'var(--rounded-lg)', textAlign: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)', position: 'relative' }}>
              <motion.div 
                initial={{ scale: 0.8, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                style={{ width: 56, height: 56, backgroundColor: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-xl)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5865f2' }}
              >
                <IconDiscord size={32} />
              </motion.div>
              <div>
                <p className="text-title-sm">Vincular servidor de Discord</p>
                <p className="text-body-sm" style={{ color: 'var(--color-muted)', maxWidth: 360 }}>Para monitorizar canales, primero debes invitar al bot de LobbyPulse a tu servidor.</p>
              </div>
              <motion.a 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                href={`/api/games/${createdGameId}/discord/invite`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn btn-primary" 
                style={{ minWidth: 200 }} 
                onClick={() => setTimeout(() => createdGameId && loadDiscordServers(createdGameId), 3000)}
              >
                Invitar bot al servidor ↗
              </motion.a>
            </div>

            {discordServers.length > 0 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginBottom: 'var(--space-md)' }}>
                <p className="label">Selecciona un servidor:</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {discordServers.map(server => (
                    <motion.button 
                      key={server.guild_id} 
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className={`btn ${selectedGuildId === server.guild_id ? 'btn-primary' : 'btn-secondary'}`} 
                      onClick={() => { setSelectedGuildId(server.guild_id); loadChannelsForServer(server.guild_id); }}
                    >
                      {server.name}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            {loadingChannels ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[1, 2, 3].map(i => (
                  <div key={'skel-' + i} className="skeleton" style={{ height: 64, borderRadius: 'var(--rounded-md)' }} />
                ))}
              </div>
            ) : (
              <motion.div 
                layout
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}
              >
                {channels.map(ch => (
                  <motion.div 
                    layout
                    key={ch.channel_id} 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ border: '1px solid var(--color-hairline)', borderRadius: 'var(--rounded-md)', overflow: 'hidden' }}
                  >
                    <div 
                      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)', backgroundColor: ch.enabled ? 'var(--color-canvas)' : 'var(--color-surface-soft)', cursor: 'pointer' }} 
                      onClick={() => toggleChannel(ch.channel_id, 'enabled', !ch.enabled)}
                    >
                      <span className="text-label-sm" style={{ flex: 1 }}>#{ch.channel_name}</span>
                      <Toggle checked={ch.enabled} onChange={() => {}} />
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
              <motion.button 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleFinish} 
                className="btn btn-primary" 
                disabled={submitting || channels.filter(c => c.enabled).length === 0}
              >
                {submitting ? 'Guardando…' : 'Finalizar →'}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }`}</style>
    </div>
  )
}
