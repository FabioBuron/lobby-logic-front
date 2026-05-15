'use client'

/**
 * ScraperSchedulePicker
 *
 * Selector de hora de inicio del scraper. El scraper corre cada 8h a partir
 * de la hora elegida. Muestra las tres ejecuciones diarias resultantes.
 *
 * Valor: entero 0–23 representando la hora UTC de la primera ejecución.
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Formatea un entero 0–23 como "HH:00" */
function fmtHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`
}

/** Devuelve las tres horas de ejecución diaria dado un start_hour */
function getRunTimes(startHour: number): string[] {
  return [0, 8, 16].map(offset => fmtHour((startHour + offset) % 24))
}

/** Devuelve los minutos que faltan para la próxima ejecución */
function minutesUntilNext(startHour: number): number {
  const now = new Date()
  const currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes()
  
  // Obtener las 3 horas del día y ordenarlas ascendentemente
  const runs = [0, 8, 16]
    .map(offset => ((startHour + offset) % 24) * 60)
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
  value: number
  onChange: (h: number) => void
  disabled?: boolean
}

import { useState, useEffect } from 'react'

export function ScraperSchedulePicker({ value, onChange, disabled }: Props) {
  const [now, setNow] = useState(new Date())

  // Actualizar el contador cada minuto
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])

  const runTimes = getRunTimes(value)
  const minsUntil = minutesUntilNext(value)
  const hoursUntil = Math.floor(minsUntil / 60)
  const minsRem = minsUntil % 60

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>

      <label className="label" htmlFor="scraper-start-hour">
        Primera ejecución del scraper (UTC)
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
        <select
          id="scraper-start-hour"
          value={value}
          onChange={e => onChange(Number(e.target.value))}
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
              {fmtHour(h)} UTC
            </option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {runTimes.map((t, i) => (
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
          <span className="text-eyebrow" style={{ color: 'var(--color-muted)', fontSize: 12 }}>
            UTC
          </span>
        </div>
      </div>

      <p className="text-body-sm" style={{ color: 'var(--color-muted)' }}>
        El scraper correrá a las{' '}
        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-body-strong)' }}>
          {runTimes.join(', ')}
        </span>{' '}
        UTC — cada 8 horas.
      </p>

      <p className="text-eyebrow" style={{ color: 'var(--color-muted-soft)', fontSize: 12 }}>
        Próxima ejecución en{' '}
        {hoursUntil > 0
          ? `${hoursUntil}h ${minsRem}min`
          : `${minsRem}min`
        }
      </p>
    </div>
  )
}