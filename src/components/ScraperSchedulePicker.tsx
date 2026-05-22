'use client'

/**
 * ScraperSchedulePicker
 *
 * Selector de hora de inicio del scraper. El scraper corre cada 8h a partir
 * de la hora elegida. Muestra las tres ejecuciones diarias resultantes.
 *
 * El usuario interactúa en su HORA LOCAL, pero el componente persiste y recibe
 * un valor en HORA UTC (entero 0–23).
 */

// ─── Helpers de conversión ───────────────────────────────────────────────────

/** Convierte una hora LOCAL (0-23) a su equivalente UTC */
function localToUtc(localHour: number): number {
  const date = new Date()
  date.setHours(localHour, 0, 0, 0)
  return date.getUTCHours()
}

/** Convierte una hora UTC (0-23) a su equivalente LOCAL */
function utcToLocal(utcHour: number): number {
  const date = new Date()
  date.setUTCHours(utcHour, 0, 0, 0)
  return date.getHours()
}

/** Formatea un entero 0–23 como "HH:00" */
function fmtHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`
}

/** Devuelve las tres horas de ejecución diaria dado un start_hour (en la misma zona que la entrada) */
function getRunTimes(startHour: number): string[] {
  return [0, 8, 16].map(offset => fmtHour((startHour + offset) % 24))
}

/** Devuelve los minutos que faltan para la próxima ejecución */
function minutesUntilNextUtc(startUtcHour: number): number {
  const now = new Date()
  const currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes()
  
  // Obtener las 3 horas del día en UTC
  const runs = [0, 8, 16]
    .map(offset => ((startUtcHour + offset) % 24) * 60)
    .sort((a, b) => a - b)

  // Encontrar la primera que sea posterior a la hora actual
  const next = runs.find(r => r > currentMinutes)
  
  if (next !== undefined) {
    return next - currentMinutes
  }
  
  // Si ya pasaron todas hoy, la próxima es la primera de mañana
  return (runs[0] + 24 * 60) - currentMinutes
}

// ─── Opciones de hora ─────────────────────────────────────────────────────────

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

// ─── Componente ───────────────────────────────────────────────────────────────

interface Props {
  value: number // Siempre UTC (0-23)
  onChange: (h: number) => void // Envía UTC (0-23)
  disabled?: boolean
}

export function ScraperSchedulePicker({ value, onChange, disabled }: Props) {
  // Convertimos el valor UTC que viene de la DB a la hora local del usuario
  const localValue = utcToLocal(value)
  
  const localRunTimes = getRunTimes(localValue)
  const utcRunTimes = getRunTimes(value)
  
  const minsUntil = minutesUntilNextUtc(value)
  const hoursUntil = Math.floor(minsUntil / 60)
  const minsRem = minsUntil % 60

  const handleLocalChange = (newLocalHour: number) => {
    // Cuando el usuario elige una hora local, la guardamos como UTC
    onChange(localToUtc(newLocalHour))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>

      <label className="label" htmlFor="scraper-start-hour">
        Primera ejecución diaria (Tu hora local)
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
        <select
          id="scraper-start-hour"
          value={localValue}
          onChange={e => handleLocalChange(Number(e.target.value))}
          disabled={disabled}
          className="input"
          style={{
            width: 'auto',
            fontFamily: 'var(--font-mono)',
            fontSize: 14,
            fontWeight: 600,
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          {HOUR_OPTIONS.map(h => (
            <option key={h} value={h}>
              {fmtHour(h)}
            </option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {localRunTimes.map((t, i) => (
            <span
              key={t}
              className="badge"
              style={{
                backgroundColor: i === 0
                  ? 'rgba(204,120,92,0.12)'
                  : 'var(--color-surface-soft)',
                color: i === 0
                  ? 'var(--color-primary)'
                  : 'var(--color-muted)',
                borderColor: i === 0
                  ? 'rgba(204,120,92,0.3)'
                  : 'var(--color-hairline)',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
              }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 4 }}>
        <p className="text-body-sm" style={{ color: 'var(--color-muted)', marginBottom: 4 }}>
          El scraper correrá cada 8 horas: <span style={{ fontWeight: 600, color: 'var(--color-ink)' }}>{localRunTimes.join(', ')}</span> (Local).
        </p>
        
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: 8, 
          padding: '8px 12px', 
          backgroundColor: 'var(--color-surface-soft)', 
          borderRadius: 'var(--rounded-md)',
          border: '1px solid var(--color-hairline-soft)',
          width: 'fit-content'
        }}>
          <span className="text-section-ribbon" style={{ fontSize: 9, opacity: 0.7 }}>Sincronización UTC</span>
          <code style={{ 
            fontFamily: 'var(--font-mono)', 
            fontSize: 11, 
            color: 'var(--color-muted)' 
          }}>
            {utcRunTimes.join(', ')} UTC
          </code>
        </div>
      </div>

      <p className="text-eyebrow" style={{ color: 'var(--color-muted-soft)', fontSize: 11, marginTop: 4 }}>
        Próxima ejecución en{' '}
        <span style={{ color: 'var(--color-warning)', fontWeight: 600 }}>
          {hoursUntil > 0
            ? `${hoursUntil}h ${minsRem}min`
            : `${minsRem}min`
          }
        </span>
      </p>
    </div>
  )
}
