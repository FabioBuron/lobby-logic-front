'use client'

/**
 * ScraperSchedulePicker
 *
 * Selector de hora de inicio del scraper. El scraper corre cada 8h a partir
 * de la hora elegida. Muestra las tres ejecuciones diarias resultantes.
 *
 * El usuario interactúa en su HORA LOCAL, pero el componente persiste y recibe
 * un valor basado en la HORA DE MADRID (Europe/Madrid), que es la zona horaria del VPS.
 */

// ─── Helpers de conversión ───────────────────────────────────────────────────

const referenciaMadrid = 'Europe/Madrid'

/** 
 * Convierte un objeto Date a una hora específica en una zona horaria 
 * Devuelve un número entero 0-23
 */
function getHourInTimezone(date: Date, tz: string): number {
  return parseInt(new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hour12: false,
    timeZone: tz
  }).format(date), 10) % 24 // % 24 maneja el caso de que devuelva "24"
}

/** 
 * Encuentra qué hora UTC corresponde a una hora específica en Madrid
 * Iteramos sobre las 24 horas para encontrar el match perfecto.
 */
function findUtcHourForMadridHour(madridHour: number): number {
  const date = new Date()
  date.setMinutes(0, 0, 0)
  for (let h = 0; h < 24; h++) {
    date.setUTCHours(h)
    if (getHourInTimezone(date, referenciaMadrid) === madridHour) {
      return h
    }
  }
  return madridHour // Fallback
}

/** Convierte una hora LOCAL (0-23) a su equivalente en MADRID (VPS) */
function localToMadrid(localHour: number): number {
  if (isNaN(localHour)) return 0
  const date = new Date()
  date.setHours(localHour, 0, 0, 0)
  return getHourInTimezone(date, referenciaMadrid)
}

/** Convierte una hora de MADRID (0-23) a su equivalente LOCAL del usuario */
function madridToLocal(madridHour: number): number {
  if (isNaN(madridHour)) return 0
  const utcHour = findUtcHourForMadridHour(madridHour)
  const date = new Date()
  date.setUTCHours(utcHour, 0, 0, 0)
  return date.getHours()
}

/** Formatea un entero 0–23 como "HH:00" */
function fmtHour(h: number): string {
  if (isNaN(h)) return "00:00"
  return `${String(h).padStart(2, '0')}:00`
}

/** Devuelve las tres horas de ejecución diaria dado un start_hour */
function getRunTimes(startHour: number): string[] {
  const validStart = isNaN(startHour) ? 0 : startHour
  return [0, 8, 16].map(offset => fmtHour((validStart + offset) % 24))
}

/** Devuelve los minutos que faltan para la próxima ejecución basándose en Madrid */
function minutesUntilNextMadrid(startMadridHour: number): number {
  if (isNaN(startMadridHour)) return 0
  const now = new Date()
  const currentMadridHour = getHourInTimezone(now, referenciaMadrid)
  const currentMadridMinutes = currentMadridHour * 60 + now.getMinutes()
  
  const runs = [0, 8, 16]
    .map(offset => ((startMadridHour + offset) % 24) * 60)
    .sort((a, b) => a - b)

  const next = runs.find(r => r > currentMadridMinutes)
  
  if (next !== undefined) {
    return next - currentMadridMinutes
  }
  
  return (runs[0] + 24 * 60) - currentMadridMinutes
}

// ─── Opciones de hora ─────────────────────────────────────────────────────────

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

// ─── Componente ───────────────────────────────────────────────────────────────

interface Props {
  value?: number // Puede venir undefined del backend
  onChange: (h: number) => void // Envía Hora de Madrid (0-23)
  disabled?: boolean
}

export function ScraperSchedulePicker({ value = 0, onChange, disabled }: Props) {
  // Aseguramos que trabajamos con un número
  const safeValue = typeof value === 'number' ? value : 0
  
  // Convertimos el valor de Madrid que viene de la DB a la hora local del usuario
  const localValue = madridToLocal(safeValue)
  
  const localRunTimes = getRunTimes(localValue)
  const madridRunTimes = getRunTimes(safeValue)
  
  const minsUntil = minutesUntilNextMadrid(safeValue)
  const hoursUntil = Math.floor(minsUntil / 60)
  const minsRem = minsUntil % 60

  const handleLocalChange = (newLocalHour: number) => {
    // Cuando el usuario elige una hora local, la guardamos como hora de Madrid
    onChange(localToMadrid(newLocalHour))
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
              key={`local-${t}-${i}`}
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
          <span className="text-section-ribbon" style={{ fontSize: 9, opacity: 0.7 }}>VPS (Madrid)</span>
          <code style={{ 
            fontFamily: 'var(--font-mono)', 
            fontSize: 11, 
            color: 'var(--color-muted)' 
          }}>
            {madridRunTimes.join(', ')} CEST/CET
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
