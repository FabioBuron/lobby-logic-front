'use client'

import { useState, useEffect, useCallback, useOptimistic, startTransition } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { useAuth } from '@clerk/nextjs'
import { api } from '@/convex/_generated/api'
import { useParams, useRouter } from 'next/navigation'
import { getChannelHint } from '@/lib/channelHints'
import { ScraperSchedulePicker } from '@/components/ScraperSchedulePicker'
import { IconSteam, IconDiscord, IconReddit } from '@/components/ui/Icons'
import { useTranslation } from '@/lib/i18n/LocalizationContext'

// ─── Tipo de canal Discord ────────────────────────────────────────────────────

type DiscordChannel = {
  channel_id:          string
  channel_name:        string
  active:              boolean
  use_name_as_context: boolean
}

type DiscordServer = {
  guild_id: string
  name: string
  member_count?: number
}

type DiscordServerChannel = {
  channel_id: string
  channel_name: string
  enabled: boolean
  useNameAsContext: boolean
}

// ─── Icons ────────────────────────────────────────────────────────────────────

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
  onActiveChange,
}: {
  channel: DiscordChannel
  gameId: string
  onUpdated: () => void
  onActiveChange: (channel: DiscordChannel, active: boolean) => void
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
            {(channel.channel_name ?? 'undefined').replace(/^#/, '')}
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
          Activo
        </span>
        <Toggle
          checked={channel.active}
          onChange={active => onActiveChange(channel, active)}
          disabled={saving}
        />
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
  const { t } = useTranslation()
  const games      = useQuery(api.games.listGames, isLoaded && isSignedIn ? {} : 'skip')
  const game       = games?.find((g: any) => g._id === gameId)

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
  const [discordServers, setDiscordServers] = useState<DiscordServer[]>([])
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null)
  const [serverChannels, setServerChannels] = useState<DiscordServerChannel[]>([])
  const [loadingChannels, setLoadingChannels] = useState(false)
  const [loadingServers, setLoadingServers] = useState(false)
  const [savingChannelId, setSavingChannelId] = useState<string | null>(null)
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

  const loadDiscordServers = useCallback(async () => {
    if (!gameId) return
    setLoadingServers(true)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/servers`)
      if (!res.ok) return
      const data = await res.json()
      setDiscordServers(data.servers ?? [])
    } catch {
      // silencioso — el usuario puede reintentar con el botón
    } finally {
      setLoadingServers(false)
    }
  }, [gameId])

  async function loadChannelsForServer(guildId: string, configuredChannels?: DiscordChannel[]) {
    setSelectedGuildId(guildId)
    setLoadingChannels(true)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/servers/${guildId}/channels`)
      if (!res.ok) return
      const data = await res.json()
      
      // Usar el parámetro si viene (datos frescos), si no, tirar del estado
      const source = configuredChannels || discordChannels
      const configured = new Map(source.map(ch => [ch.channel_id, ch]))
      
      setServerChannels((data.channels ?? []).map((ch: any) => {
        const channelName = ch.channel_name ?? ch.name ?? 'sin-nombre'
        const existing = configured.get(ch.channel_id)
        return {
          channel_id: ch.channel_id,
          channel_name: channelName,
          enabled: existing?.active ?? false,
          useNameAsContext: existing?.use_name_as_context ?? getChannelHint(channelName).length > 0,
        }
      }))
    } catch {
      setServerChannels([])
    } finally {
      setLoadingChannels(false)
    }
  }

  async function refreshDiscordServers() {
    setLoadingServers(true)
    try {
      await loadDiscordServers()
      
      // Traemos los canales configurados manualmente para tener el dato más fresco
      const res = await fetch(`/api/games/${gameId}/discord/channels`)
      if (res.ok) {
        const data = await res.json()
        const fresh = data.channels ?? []
        setDiscordChannels(fresh)
        
        // Si hay un servidor seleccionado, forzamos su recarga con los datos nuevos
        if (selectedGuildId) {
          await loadChannelsForServer(selectedGuildId, fresh)
        }
      }
    } finally {
      setLoadingServers(false)
    }
  }

  async function toggleServerChannel(channel: DiscordServerChannel, enabled: boolean) {
    setServerChannels(prev => prev.map(ch =>
      ch.channel_id === channel.channel_id ? { ...ch, enabled } : ch
    ))
    setSavingChannelId(channel.channel_id)

    try {
      const res = await fetch(`/api/games/${gameId}/discord/channels${enabled ? '' : `/${channel.channel_id}`}`, {
        method: enabled ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: enabled ? JSON.stringify({
          channel_id: channel.channel_id,
          use_name_as_context: channel.useNameAsContext,
        }) : undefined,
      })

      if (!res.ok) {
        setServerChannels(prev => prev.map(ch =>
          ch.channel_id === channel.channel_id ? { ...ch, enabled: !enabled } : ch
        ))
        setErrors([`No se pudo ${enabled ? 'activar' : 'desactivar'} #${channel.channel_name}`])
        return
      }

      await fetchDiscordChannels()
    } catch {
      setServerChannels(prev => prev.map(ch =>
        ch.channel_id === channel.channel_id ? { ...ch, enabled: !enabled } : ch
      ))
      setErrors([`Error de red al actualizar #${channel.channel_name}`])
    } finally {
      setSavingChannelId(null)
    }
  }

  async function toggleConfiguredChannel(channel: DiscordChannel, active: boolean) {
    setSavingChannelId(channel.channel_id)
    try {
      const res = await fetch(`/api/games/${gameId}/discord/channels${active ? '' : `/${channel.channel_id}`}`, {
        method: active ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: active ? JSON.stringify({
          channel_id: channel.channel_id,
          use_name_as_context: channel.use_name_as_context,
        }) : undefined,
      })

      if (!res.ok) {
        setErrors([`No se pudo ${active ? 'activar' : 'desactivar'} #${channel.channel_name}`])
        return
      }

      await fetchDiscordChannels()
      setServerChannels(prev => prev.map(ch =>
        ch.channel_id === channel.channel_id ? { ...ch, enabled: active } : ch
      ))
    } catch {
      setErrors([`Error de red al actualizar #${channel.channel_name}`])
    } finally {
      setSavingChannelId(null)
    }
  }

  useEffect(() => {
    if (game?.discord_enabled) {
      fetchDiscordChannels()
      loadDiscordServers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.discord_enabled])

  useEffect(() => {
    if (!initialized) return
    if (discordEnabled) {
      fetchDiscordChannels()
      loadDiscordServers()
    } else {
      setDiscordChannels([])
      setDiscordServers([])
      setServerChannels([])
      setSelectedGuildId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discordEnabled, initialized])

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

          <Section title={t('general_info')}>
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
            backgroundColor: 'var(--color-danger-bg-soft)',
            border: '1px solid var(--color-danger-border)',
            borderRadius: 'var(--rounded-lg)',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: 'var(--space-md) var(--space-lg)',
              borderBottom: '1px solid var(--color-danger-border)',
              backgroundColor: 'var(--color-danger-bg)',
            }}>
              <p className="text-eyebrow" style={{ color: 'var(--color-error)', fontSize: 10 }}>Zona de peligro</p>
            </div>
            <div style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              
              {/* Pausar/Reactivar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)' }}>
                <div style={{ flex: 1 }}>
                  <p className="text-label-sm" style={{ color: 'var(--color-ink)' }}>
                    {optimisticGame?.active ? t('pause_monitoring') : t('reactivate_monitoring')}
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
                  {optimisticGame?.active ? t('pause_game') : t('reactivate_game')}
                </button>
              </div>

              <hr style={{ border: 'none', borderTop: '1px solid var(--color-danger-border)', margin: '4px 0' }} />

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
                <p className="text-label-sm" style={{ color: 'var(--color-error)' }}>{t('irreversible_action')}</p>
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
          <Section title={t('data_sources')}>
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
                    placeholder={t('add_app_id')}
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
                    onChange={vals => setSubreddits(vals.map(s => s.replace(/^r\//, '').trim()))}
                    placeholder={t('add_subreddit')}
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', animation: 'fadeIn var(--transition-fast)' }}>
                  <div style={{
                    padding: 'var(--space-md)',
                    backgroundColor: 'var(--color-canvas)',
                    border: '1px dashed var(--color-hairline)',
                    borderRadius: 'var(--rounded-md)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-sm)',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)', flexWrap: 'wrap' }}>
                      <div>
                        <p className="text-label-sm" style={{ color: 'var(--color-body-strong)' }}>Vincular servidor</p>
                        <p className="text-body-sm" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
                          Invita el bot y comprueba servidores para seleccionar canales nuevos.
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                        <a
                          href={`/api/games/${gameId}/discord/invite`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm"
                        >
                          Invitar bot ↗
                        </a>
                        <button
                          onClick={refreshDiscordServers}
                          className="btn btn-secondary btn-sm"
                          disabled={loadingServers}
                        >
                          {loadingServers ? 'Comprobando…' : 'Comprobar servidores ↻'}
                        </button>
                      </div>
                    </div>

                    {discordServers.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
                        <p className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>Servidores disponibles</p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {discordServers.map(server => (
                            <button
                              key={server.guild_id}
                              className={`btn ${selectedGuildId === server.guild_id ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                              onClick={() => loadChannelsForServer(server.guild_id)}
                            >
                              {server.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedGuildId && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                      <p className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>Canales del servidor seleccionado</p>
                      {loadingChannels ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {[1, 2, 3].map(i => <div key={'server-skel-' + i} className="skeleton" style={{ height: 44, borderRadius: 'var(--rounded-md)' }} />)}
                        </div>
                      ) : serverChannels.length === 0 ? (
                        <div style={{ padding: 'var(--space-md)', border: '1px dashed var(--color-hairline)', borderRadius: 'var(--rounded-md)' }}>
                          <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>No se encontraron canales de texto en este servidor.</p>
                        </div>
                      ) : (
                        serverChannels.map(ch => (
                          <div
                            key={ch.channel_id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 'var(--space-md)',
                              padding: 'var(--space-sm) var(--space-md)',
                              backgroundColor: ch.enabled ? 'var(--color-canvas)' : 'var(--color-surface-soft)',
                              border: '1px solid var(--color-hairline-soft)',
                              borderRadius: 'var(--rounded-md)',
                            }}
                          >
                            <span className="text-label-sm" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-body-strong)' }}>
                              {ch.channel_name?.replace(/^#/, '')}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexShrink: 0 }}>
                              <span className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}>
                                Monitorizar
                              </span>
                              <Toggle
                                checked={ch.enabled}
                                onChange={enabled => toggleServerChannel(ch, enabled)}
                                disabled={savingChannelId === ch.channel_id}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <p className="text-eyebrow" style={{ fontSize: 10, color: 'var(--color-muted)' }}>Canales configurados</p>
                      <button onClick={fetchDiscordChannels} className="btn btn-ghost btn-sm" style={{ color: 'var(--color-muted)' }}>
                        Actualizar lista
                      </button>
                    </div>

                    {loadingChannels && !selectedGuildId ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
                        gap: 'var(--space-sm)',
                        textAlign: 'center'
                      }}>
                        <div style={{ color: 'var(--color-muted)', marginBottom: 4 }}>
                          <IconDiscord size={32} />
                        </div>
                        <p className="text-body-sm" style={{ color: 'var(--color-ink)', fontWeight: 600 }}>No hay canales configurados</p>
                        <p className="text-body-sm" style={{ color: 'var(--color-muted)', fontSize: 12 }}>Selecciona un servidor y activa los canales que quieras monitorizar.</p>
                      </div>
                    ) : (
                      discordChannels.map(ch => (
                        <DiscordChannelRow
                          key={ch.channel_id}
                          channel={ch}
                          gameId={gameId}
                          onUpdated={fetchDiscordChannels}
                          onActiveChange={toggleConfiguredChannel}
                        />
                      ))
                    )}
                  </div>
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
