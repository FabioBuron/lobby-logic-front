'use client'

import { useState, useEffect, useCallback, useOptimistic, startTransition } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams, useRouter } from 'next/navigation'
import { getChannelHint } from '@/lib/channelHints'
import { ScraperSchedulePicker } from '@/components/ScraperSchedulePicker'

// ─── Tipo de canal Discord ────────────────────────────────────────────────────

type DiscordChannel = {
  channel_id:          string
  channel_name:        string
  active:              boolean
  use_name_as_context: boolean
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSteam({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M7 0a7 7 0 0 0-7 7 7 7 0 0 0 .08 1.04l3.76 1.55a1.97 1.97 0 0 1 1.11-.34l1.67-2.42v-.03A2.63 2.63 0 1 1 9.25 9.3l-2.37 1.7c0 .04 0 .09.01.13a1.97 1.97 0 1 1-3.92-.22L.56 9.42A7 7 0 1 0 7 0Z"/>
    </svg>
  )
}

function IconReddit({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M14 7a2 2 0 0 0-2-2 2 2 0 0 0-1.35.52C9.6 5 8.53 4.77 7.35 4.7l.6-2.82 1.94.41A1.2 1.2 0 1 0 11.1 1a1.2 1.2 0 0 0-1.15.87L7.7 1.44a.2.2 0 0 0-.24.15l-.68 3.14c-1.2.06-2.29.28-3.33.8A2 2 0 0 0 0 7a2 2 0 0 0 1.05 1.76A3.6 3.6 0 0 0 1 9.25C1 11.32 3.69 13 7 13s6-1.68 6-3.75a3.6 3.6 0 0 0-.05-.49A2 2 0 0 0 14 7Z"/>
    </svg>
  )
}

function IconDiscord({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor">
      <path d="M11.86 2.4A11.54 11.54 0 0 0 9.01 1.5a.04.04 0 0 0-.05.02 8.06 8.06 0 0 0-.35.73 10.65 10.65 0 0 0-3.22 0 7.43 7.43 0 0 0-.36-.73.04.04 0 0 0-.05-.02A11.5 11.5 0 0 0 2.14 2.4a.04.04 0 0 0-.02.02C.31 5.1-.18 7.7.06 10.28a.05.05 0 0 0 .02.03 11.6 11.6 0 0 0 3.5 1.77.05.05 0 0 0 .05-.02c.27-.37.51-.76.72-1.17a.04.04 0 0 0-.02-.06 7.64 7.64 0 0 1-1.1-.52.04.04 0 0 1 0-.07l.22-.17a.04.04 0 0 1 .05 0c2.3 1.05 4.8 1.05 7.07 0a.04.04 0 0 1 .05 0l.22.17a.04.04 0 0 1 0 .07 7.2 7.2 0 0 1-1.1.52.04.04 0 0 0-.02.06c.21.41.46.8.72 1.17a.05.05 0 0 0 .05.02 11.55 11.55 0 0 0 3.5-1.77.05.05 0 0 0 .03-.03c.29-2.99-.49-5.58-2.06-7.86Z"/>
    </svg>
  )
}

function IconPlus({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
      <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  )
}

function IconClose({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 11 11" fill="none">
      <path d="M1 1l9 9M10 1L1 10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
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

// ─── Toggle switch ────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} style={{
      width: 36, height: 20, borderRadius: 10,
      backgroundColor: checked ? 'var(--color-primary)' : 'var(--color-hairline)',
      border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
      position: 'relative', transition: 'background-color var(--transition-fast)', flexShrink: 0,
    }}>
      <span style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%', backgroundColor: 'white',
        transition: 'left var(--transition-fast)',
      }} />
    </button>
  )
}

// ─── Tag input (subreddits / app IDs) ────────────────────────────────────────

function TagInput({ values, onChange, placeholder, validate }: {
  values: string[]
  onChange: (vals: string[]) => void
  placeholder: string
  validate?: (val: string) => boolean
}) {
  const [input, setInput] = useState('')

  function add() {
    const v = input.trim()
    if (!v) return
    if (validate && !validate(v)) return
    if (!values.includes(v)) onChange([...values, v])
    setInput('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {values.map(v => (
          <span key={v} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600,
            padding: '2px 6px',
            backgroundColor: 'var(--color-surface-card)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 'var(--rounded-sm)',
            color: 'var(--color-body-strong)',
          }}>
            {v}
            <button onClick={() => onChange(values.filter(x => x !== v))} style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--color-muted-soft)', padding: 0, lineHeight: 1,
            }}><IconClose /></button>
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
        <input
          className="input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())}
          placeholder={placeholder}
          style={{ flex: 1, fontSize: 13 }}
        />
        <button onClick={add} className="btn btn-secondary btn-sm" style={{ flexShrink: 0 }}>
          <IconPlus />
        </button>
      </div>
    </div>
  )
}

// ─── Bloque de sección ────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{
      backgroundColor: 'var(--color-canvas)',
      border: '1px solid var(--color-hairline)',
      borderRadius: 'var(--rounded-lg)',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: 'var(--space-md) var(--space-lg)',
        borderBottom: '1px solid var(--color-hairline)',
        backgroundColor: 'var(--color-surface-soft)',
      }}>
        <p className="text-eyebrow" style={{ color: 'var(--color-muted)' }}>{title}</p>
      </div>
      <div style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
        {children}
      </div>
    </div>
  )
}

// ─── Health indicator ─────────────────────────────────────────────────────────

type HealthStatus = 'checking' | 'ok' | 'warn' | 'down'

function HealthDot({ status }: { status: HealthStatus }) {
  const colors: Record<HealthStatus, string> = {
    checking: 'var(--color-muted-soft)',
    ok:       'var(--color-success)',
    warn:     'var(--color-warning)',
    down:     'var(--color-error)',
  }
  const labels: Record<HealthStatus, string> = {
    checking: 'Comprobando…',
    ok:       'Operativo',
    warn:     'Sin datos recientes',
    down:     'No responde',
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{
        width: 7, height: 7, borderRadius: '50%',
        backgroundColor: colors[status],
        animation: status === 'ok' ? 'pulse 2s ease infinite' : 'none',
        flexShrink: 0,
      }} />
      <span className="text-eyebrow" style={{ fontSize: 10, color: colors[status] }}>{labels[status]}</span>
    </div>
  )
}

// ─── Fila de canal Discord con toggle de contexto ─────────────────────────────

function DiscordChannelRow({
  channel,
  gameId,
  onUpdated,
}: {
  channel: DiscordChannel
  gameId: string
  onUpdated: () => void
}) {
  const [saving, setSaving]   = useState(false)
  const [savedOk, setSavedOk] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const hints = getChannelHint(channel.channel_name ?? '')
  const [useContext, setUseContext] = useState(channel.use_name_as_context ?? false)

  async function handleToggle(val: boolean) {
    setUseContext(val)          // optimista
    setSaving(true)
    setSavedOk(false)
    setSaveError(null)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/channels`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel_id: channel.channel_id, use_name_as_context: val }),
      })

      // Fix #4: comprobar res.ok antes de mostrar confirmación
      if (res.ok) {
        setSavedOk(true)
        setTimeout(() => setSavedOk(false), 2000)
        onUpdated()  // Fix #4: invocar callback tras éxito
      } else {
        setUseContext(!val)  // revert
        setSaveError(res.status === 404 ? 'Canal inactivo o no encontrado' : 'Error al guardar')
        setTimeout(() => setSaveError(null), 3000)
      }
    } catch {
      setUseContext(!val)  // revert en error de red
      setSaveError('Error de red')
      setTimeout(() => setSaveError(null), 3000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 'var(--space-md)',
      padding: 'var(--space-sm) var(--space-md)',
      backgroundColor: channel.active ? 'var(--color-canvas)' : 'var(--color-surface-soft)',
      border: '1px solid var(--color-hairline-soft)',
      borderRadius: 'var(--rounded-md)',
    }}>
      {/* Info del canal */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 2 }}>
          <span className="text-label-sm" style={{
            color: channel.active ? 'var(--color-body-strong)' : 'var(--color-muted)',
            fontFamily: 'var(--font-mono)',
          }}>
            #{channel.channel_name ?? 'undefined'}
          </span>
          {!channel.active && (
            <span className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-muted-soft)' }}>
              inactivo
            </span>
          )}
        </div>

        {/* Fix #8: texto diferenciado según estado del toggle */}
        {hints.length > 0 && !useContext && (
          <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-primary)' }}>
            💡 Recomendado para {hints.join(' / ')}
          </p>
        )}
        {hints.length > 0 && useContext && (
          <p className="text-eyebrow" style={{ fontSize: 9, color: 'var(--color-success)' }}>
            ✓ Usando contexto: {hints.join(' / ')}
          </p>
        )}
      </div>

      {/* Toggle "Usar nombre como contexto" */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexShrink: 0 }}>
        <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}>
          Usar como contexto
        </span>
        <Toggle
          checked={useContext}
          onChange={handleToggle}
          disabled={saving || !channel.active}
        />
        {savedOk && (
          <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-success)', whiteSpace: 'nowrap' }}>
            Guardado ✓
          </span>
        )}
        {saveError && (
          <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-error)', whiteSpace: 'nowrap' }}>
            {saveError}
          </span>
        )}
      </div>
    </div>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function SettingsPage() {
  const params = useParams()
  const { push, replace } = useRouter()
  const gameId = params.gameId as string

  const { isLoaded, isSignedIn } = useAuth()
  const games      = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game       = games?.find(g => g._id === gameId)

  // Toggle optimista para el estado del juego
  const [optimisticGame, applyOptimisticGame] = useOptimistic(
    game,
    (state, active: boolean) => state ? { ...state, active } : state
  )

  // Form state — inicializado cuando el juego carga
  const [name,         setName]         = useState('')
  const [steamEnabled, setSteamEnabled] = useState(false)
  const [steamIds,     setSteamIds]     = useState<string[]>([])
  const [redditEnabled,setRedditEnabled]= useState(false)
  const [subreddits,   setSubreddits]   = useState<string[]>([])
  const [discordEnabled, setDiscordEnabled] = useState(false)
  const [discordChannels, setDiscordChannels] = useState<DiscordChannel[]>([])
  const [loadingChannels, setLoadingChannels] = useState(false)
  const [scraperStartHour, setScraperStartHour] = useState(9)
  const [initialized,  setInitialized]  = useState(false)
  const [saving,       setSaving]       = useState(false)
  const [saved,        setSaved]        = useState(false)
  const [errors,       setErrors]       = useState<string[]>([])
  const [deleteConfirm,setDeleteConfirm]= useState(false)
  const [deleteConfirmName, setDeleteConfirmName] = useState('')
  const [deleting,     setDeleting]     = useState(false)

  // Salud de scrapers
  const [health, setHealth] = useState<Record<string, HealthStatus>>({
    steam: 'checking', reddit: 'checking', discord: 'checking',
  })

  // Hidratar form cuando carga el juego
  useEffect(() => {
    if (!game || initialized) return
    setName(game.name)
    setSteamEnabled(game.steam_enabled)
    setSteamIds((game.steam_app_ids ?? []).map(String))
    setRedditEnabled(game.reddit_enabled)
    setSubreddits(game.reddit_subreddits ?? [])
    setDiscordEnabled(game.discord_enabled)
    setScraperStartHour(game.scraper_start_hour ?? 9)
    setInitialized(true)
  }, [game, initialized])

  // Salud de scrapers
  useEffect(() => {
    async function checkHealth() {
      const sources = ['steam', 'reddit', 'discord']
      for (const src of sources) {
        try {
          const res = await fetch(`/api/scrapers/${src}/health`, { method: 'GET' })
          setHealth(prev => ({ ...prev, [src]: res.ok ? 'ok' : 'down' }))
        } catch {
          setHealth(prev => ({ ...prev, [src]: 'down' }))
        }
      }
    }
    checkHealth()
  }, [])

  // Cargar canales Discord
  const fetchDiscordChannels = useCallback(async () => {
    if (!gameId) return
    setLoadingChannels(true)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/channels`)
      if (res.ok) {
        const data = await res.json()
        setDiscordChannels(data.channels ?? [])
      }
    } catch {
      // silencioso — la lista queda vacía
    } finally {
      setLoadingChannels(false)
    }
  }, [gameId])

  useEffect(() => {
    if (game?.discord_enabled) fetchDiscordChannels()
  }, [game?.discord_enabled, fetchDiscordChannels])

  useEffect(() => {
    if (!initialized) return
    if (discordEnabled) fetchDiscordChannels()
    else setDiscordChannels([])
  }, [discordEnabled, initialized, fetchDiscordChannels])

 // ✅ DESPUES — en handleSave, construir body diferencial
async function handleSave() {
  if (!game) return
  setSaving(true)
  setSaved(false)
  setErrors([])

  try {
    // Construir solo los campos que cambiaron respecto al juego actual
    const changes: Record<string, any> = {}

    const trimmedName = name.trim() || game.name
    if (trimmedName !== game.name)                     changes.name = trimmedName
    if (steamEnabled !== game.steam_enabled)           changes.steam_enabled = steamEnabled
    if (redditEnabled !== game.reddit_enabled)         changes.reddit_enabled = redditEnabled
    if (discordEnabled !== game.discord_enabled)       changes.discord_enabled = discordEnabled
    if (scraperStartHour !== game.scraper_start_hour)  changes.scraper_start_hour = scraperStartHour

    // Arrays — comparar por contenido
    const newSteamIds = steamEnabled ? steamIds.map(Number).filter(Boolean) : []
    const oldSteamIds = game.steam_app_ids ?? []
    if (JSON.stringify(newSteamIds.sort()) !== JSON.stringify([...oldSteamIds].sort())) {
      changes.steam_app_ids = newSteamIds
    }

    const newSubs = redditEnabled ? subreddits : []
    const oldSubs = game.reddit_subreddits ?? []
    if (JSON.stringify(newSubs.sort()) !== JSON.stringify([...oldSubs].sort())) {
      changes.reddit_subreddits = newSubs
    }

    // Si nada cambió, no hacer la request
    if (Object.keys(changes).length === 0) {
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
      return
    }

    const res = await fetch(`/api/games/${gameId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    })

    const data = await res.json()
    if (!res.ok) {
      setErrors([data.error ?? 'Error al guardar los cambios'])
      return
    }
    
    if (data.errors?.length) {
      setErrors(data.errors)
    } else {
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    }
  } catch (e) {
    console.error('Error guardando settings:', e)
    setErrors(['Error de red al conectar con el servidor'])
  } finally {
    setSaving(false)
  }
}

  async function handlePause() {
    if (!game) return
    const newActive = !optimisticGame?.active
    
    startTransition(() => {
      applyOptimisticGame(newActive)
    })

    try {
      const res = await fetch(`/api/games/${gameId}/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: newActive }),
      })
      
      const data = await res.json()
      if (!res.ok || data.errors?.length) {
        const msg = data.errors?.join(', ') ?? 'Error al cambiar estado'
        setErrors([`Pausar/reanudar: ${msg}`])
        // revertir optimista
        startTransition(() => applyOptimisticGame(!newActive))
      }
    } catch (err) {
      console.error('Error al cambiar estado de juego:', err)
      setErrors(['Error de red al cambiar estado'])
      startTransition(() => applyOptimisticGame(!newActive))
    }
  }

  async function handleDelete() {
    if (!deleteConfirm) {
      setDeleteConfirm(true);
      return
    }

    if (deleteConfirmName !== game?.name) return

    setDeleting(true)
    setErrors([])
    try {
      const res = await fetch(`/api/games/${gameId}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setErrors([data.error ?? 'No se pudo borrar el juego. Inténtalo de nuevo.'])
        setDeleting(false)
        return
      }
      push('/')
    } catch {
      setErrors(['Error de red al intentar eliminar el juego.'])
      setDeleting(false)
    }
  }
  if (!game) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
        {[1, 2, 3].map(i => (
          <div key={i} className="skeleton" style={{ height: 120, borderRadius: 'var(--rounded-lg)' }} />
        ))}
      </div>
    )
  }

  return (
    <div className="settings-page">
      {/* ── Header con Acciones ── */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'flex-end', 
        marginBottom: 'var(--space-xl)',
        borderBottom: '1px solid var(--color-hairline)',
        paddingBottom: 'var(--space-md)'
      }}>
        <div>
          <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-xs)' }}>
            Configuración del juego
          </p>
          <h2 className="text-display-sm" style={{ color: 'var(--color-ink)' }}>{game.name}</h2>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          {saved && (
            <span className="badge badge-success" style={{ animation: 'fadeIn 0.3s' }}>Cambios guardados</span>
          )}
          <button
            onClick={handleSave}
            className="btn btn-primary"
            disabled={saving}
            style={{ minWidth: 160, justifyContent: 'center' }}
          >
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>

      <div className="settings-grid">
        {/* ── Columna Izquierda: Configuración Base ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
          {errors.length > 0 && (
            <div style={{
              padding: 'var(--space-md)',
              backgroundColor: 'rgba(198,69,69,0.05)',
              border: '1px solid var(--color-error)',
              borderRadius: 'var(--rounded-lg)',
              color: 'var(--color-error)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <IconWarning size={16} />
                <p className="text-label-sm">No se pudieron sincronizar todos los cambios:</p>
              </div>
              <ul style={{ margin: 0, paddingLeft: 24, fontSize: 13 }}>
                {errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            </div>
          )}

          <Section title="Información general">
            <div>
              <label className="label">Nombre del juego</label>
              <input
                className="input"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ej: Dota 2"
              />
            </div>

            <div style={{ paddingTop: 'var(--space-xs)' }}>
              <p className="text-eyebrow" style={{ color: 'var(--color-muted)', marginBottom: 'var(--space-sm)', fontSize: 10 }}>
                Programación de tareas
              </p>
              <ScraperSchedulePicker
                value={scraperStartHour}
                onChange={setScraperStartHour}
                disabled={!optimisticGame?.active}
                running={optimisticGame?.scraper_running}
              />
            </div>
          </Section>

          {/* Zona de peligro */}
          <div style={{
            backgroundColor: 'rgba(198,69,69,0.02)',
            border: '1px solid rgba(198,69,69,0.15)',
            borderRadius: 'var(--rounded-lg)',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: 'var(--space-md) var(--space-lg)',
              borderBottom: '1px solid rgba(198,69,69,0.1)',
              backgroundColor: 'rgba(198,69,69,0.04)',
            }}>
              <p className="text-eyebrow" style={{ color: 'var(--color-error)', fontSize: 10 }}>Zona de peligro</p>
            </div>
            <div style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              
              {/* Pausar/Reactivar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)' }}>
                <div style={{ flex: 1 }}>
                  <p className="text-label-sm" style={{ color: 'var(--color-ink)' }}>
                    {optimisticGame?.active ? 'Pausar monitorización' : 'Reactivar monitorización'}
                  </p>
                  <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                    {optimisticGame?.active
                      ? 'Para temporalmente los scrapers. Los datos existentes se conservan.'
                      : 'Reanuda la recolección de mensajes para este juego.'}
                  </p>
                </div>
                <button
                  onClick={handlePause}
                  className="btn btn-secondary btn-sm"
                  style={{ 
                    flexShrink: 0, 
                    borderColor: optimisticGame?.active ? 'var(--color-warning)' : 'var(--color-success)', 
                    color: optimisticGame?.active ? 'var(--color-warning)' : 'var(--color-success)' 
                  }}
                >
                  {optimisticGame?.active ? 'Pausar juego' : 'Reactivar juego'}
                </button>
              </div>

              <hr style={{ border: 'none', borderTop: '1px solid rgba(198,69,69,0.1)', margin: '4px 0' }} />

              {/* Eliminar */}
              {!deleteConfirm ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)' }}>
                  <div style={{ flex: 1 }}>
                    <p className="text-label-sm" style={{ color: 'var(--color-error)' }}>Eliminar juego</p>
                    <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>Borra todos los datos permanentemente.</p>
                  </div>
                  <button onClick={handleDelete} className="btn btn-destructive btn-sm">Eliminar</button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'flex-start' }}>
                    <div style={{ color: 'var(--color-error)', marginTop: 2 }}>
                      <IconWarning size={16} />
                    </div>
                    <div>
                      <p className="text-label-sm" style={{ color: 'var(--color-error)' }}>Acción irreversible</p>
                      <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
                        Escribe <strong>{game.name}</strong> para confirmar la eliminación:
                      </p>
                    </div>
                  </div>
                  <input
                    className="input"
                    style={{ borderColor: deleteConfirmName === game.name ? 'var(--color-success)' : 'var(--color-hairline)' }}
                    value={deleteConfirmName}
                    onChange={e => setDeleteConfirmName(e.target.value)}
                    autoFocus
                  />
                  <button
                    onClick={handleDelete}
                    disabled={deleting || deleteConfirmName !== game.name}
                    className="btn btn-primary"
                    style={{ 
                      backgroundColor: deleteConfirmName === game.name ? 'var(--color-error)' : 'var(--color-hairline)',
                      borderColor: deleteConfirmName === game.name ? 'var(--color-error)' : 'var(--color-hairline)',
                      color: deleteConfirmName === game.name ? 'white' : 'var(--color-muted)',
                      width: '100%',
                      justifyContent: 'center'
                    }}
                  >
                    {deleting ? 'Eliminando…' : 'Eliminar definitivamente'}
                  </button>
                  <button 
                    onClick={() => { setDeleteConfirm(false); setDeleteConfirmName(''); }}
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'center', color: 'var(--color-muted)' }}
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Columna Derecha: Fuentes de Datos ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
          <Section title="Fuentes de datos">
            {/* Steam */}
            <div style={{ 
              padding: 'var(--space-md)', 
              backgroundColor: 'var(--color-surface-soft)', 
              borderRadius: 'var(--rounded-md)',
              border: '1px solid var(--color-hairline-soft)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: steamEnabled ? 'var(--space-md)' : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <span style={{ color: '#1a9fff' }}><IconSteam size={16} /></span>
                  <p className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>Steam</p>
                  {steamEnabled && <HealthDot status={health.steam} />}
                </div>
                <Toggle checked={steamEnabled} onChange={setSteamEnabled} />
              </div>
              {steamEnabled && (
                <div style={{ animation: 'fadeIn var(--transition-fast)' }}>
                  <label className="label" style={{ fontSize: 11, color: 'var(--color-muted)', marginBottom: 6 }}>App IDs monitorizados</label>
                  <TagInput
                    values={steamIds}
                    onChange={setSteamIds}
                    placeholder="Añadir App ID..."
                    validate={v => /^\d+$/.test(v)}
                  />
                </div>
              )}
            </div>

            {/* Reddit */}
            <div style={{ 
              padding: 'var(--space-md)', 
              backgroundColor: 'var(--color-surface-soft)', 
              borderRadius: 'var(--rounded-md)',
              border: '1px solid var(--color-hairline-soft)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: redditEnabled ? 'var(--space-md)' : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <span style={{ color: '#e05a1a' }}><IconReddit size={16} /></span>
                  <p className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>Reddit</p>
                  {redditEnabled && <HealthDot status={health.reddit} />}
                </div>
                <Toggle checked={redditEnabled} onChange={setRedditEnabled} />
              </div>
              {redditEnabled && (
                <div style={{ animation: 'fadeIn var(--transition-fast)' }}>
                  <label className="label" style={{ fontSize: 11, color: 'var(--color-muted)', marginBottom: 6 }}>Subreddits monitorizados</label>
                  <TagInput
                    values={subreddits}
                    onChange={setSubreddits}
                    placeholder="Añadir subreddit..."
                  />
                </div>
              )}
            </div>

            {/* Discord */}
            <div style={{ 
              padding: 'var(--space-md)', 
              backgroundColor: 'var(--color-surface-soft)', 
              borderRadius: 'var(--rounded-md)',
              border: '1px solid var(--color-hairline-soft)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: discordEnabled ? 'var(--space-md)' : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <span style={{ color: '#5865f2' }}><IconDiscord size={16} /></span>
                  <p className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>Discord</p>
                  {discordEnabled && <HealthDot status={health.discord} />}
                </div>
                <Toggle checked={discordEnabled} onChange={setDiscordEnabled} />
              </div>

              {discordEnabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', animation: 'fadeIn var(--transition-fast)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <p className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>Canales configurados</p>
                    </div>

                    {loadingChannels ? (                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {[1, 2].map(i => <div key={'skel-' + i} className="skeleton" style={{ height: 44, borderRadius: 'var(--rounded-md)' }} />)}
                    </div>
                  ) : discordChannels.length === 0 ? (
                  <div style={{
                    padding: 'var(--space-lg)',
                    backgroundColor: 'var(--color-surface-soft)',
                    border: '1px dashed var(--color-hairline)',
                    borderRadius: 'var(--rounded-md)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 'var(--space-md)',
                    textAlign: 'center'
                  }}>
                    <div style={{ color: 'var(--color-muted)', marginBottom: 4 }}>
                      <IconDiscord size={32} />
                    </div>
                    <div>
                      <p className="text-body-sm" style={{ color: 'var(--color-ink)', fontWeight: 600 }}>No hay canales configurados</p>
                      <p className="text-body-sm" style={{ color: 'var(--color-muted)', fontSize: 12 }}>Para monitorizar Discord, primero debes invitar al bot y seleccionar un servidor.</p>
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <a 
                        href={`/api/games/${gameId}/discord/invite`} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="btn btn-primary btn-sm"
                      >
                        Invitar bot ↗
                      </a>
                      <button 
                        onClick={fetchDiscordChannels}
                        className="btn btn-secondary btn-sm"
                      >
                        Actualizar lista
                      </button>
                    </div>
                  </div>
                  ) : (

                    discordChannels.map(ch => (
                      <DiscordChannelRow
                        key={ch.channel_id}
                        channel={ch}
                        gameId={gameId}
                        onUpdated={fetchDiscordChannels}
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          </Section>
        </div>
      </div>

      <style>{`
        .settings-page {
          width: 100%;
          animation: fadeIn var(--transition-base);
        }
        .settings-grid {
          display: grid;
          grid-template-columns: 450px 1fr;
          gap: var(--space-xl);
          align-items: start;
        }
        @media (max-width: 1100px) {
          .settings-grid {
            grid-template-columns: 1fr;
          }
        }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
      `}</style>
    </div>
  )
}
