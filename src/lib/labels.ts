export const LABEL_MAP_ES: Record<string, string> = {
  Bug: 'Bug',
  Balance: 'Balance',
  Criticism: 'Crítica',
  Suggestion: 'Sugerencia',
  Appreciation: 'Aprecio',
  Performance: 'Rendimiento',
  Junk: 'Basura',
  Generic: 'Genérico',
}

export const LABEL_MAP_EN: Record<string, string> = {
  Bug: 'Bug',
  Balance: 'Balance',
  Criticism: 'Criticism',
  Suggestion: 'Suggestion',
  Appreciation: 'Appreciation',
  Performance: 'Performance',
  Junk: 'Junk',
  Generic: 'Generic',
}

// ─── Arrays canónicos ─────────────────────────────────────────────────────────

/** Todas las labels del sistema. Siempre PascalCase EN. Única fuente de verdad. */
export const ALL_LABELS = [
  'Bug', 'Balance', 'Criticism', 'Suggestion',
  'Appreciation', 'Performance', 'Junk', 'Generic',
] as const
export type Label = typeof ALL_LABELS[number]

/** Labels analíticas (gráficas, insights). Junk/Generic son auxiliares, no métricas. */
export const ANALYTIC_LABELS = [
  'Bug', 'Balance', 'Criticism', 'Suggestion',
  'Appreciation', 'Performance',
] as const
export type AnalyticLabel = typeof ANALYTIC_LABELS[number]

/** Labels disponibles para alertas de volumen. Incluye Junk/Generic. */
export const ALERT_VOLUME_LABELS = [
  'Bug', 'Balance', 'Criticism', 'Suggestion',
  'Appreciation', 'Performance', 'Junk', 'Generic',
] as const

// ─── Normalización humana ES → EN ─────────────────────────────────────────────

export const HUMAN_LABEL_NORMALIZE: Record<string, string> = {
  Bug: 'Bug', Balance: 'Balance',
  Crítica: 'Criticism', Criticism: 'Criticism',
  Sugerencia: 'Suggestion', Suggestion: 'Suggestion',
  Aprecio: 'Appreciation', Appreciation: 'Appreciation',
  Rendimiento: 'Performance', Performance: 'Performance',
  Basura: 'Junk', Junk: 'Junk',
  Genérico: 'Generic', Generic: 'Generic',
}

// ─── Colores sólidos (para badges, chips, bordes) ─────────────────────────────

export const LABEL_COLORS: Record<string, string> = {
  Bug: '#c64545',
  Balance: '#d4a017',
  Crítica: '#6c6a64',
  Criticism: '#6c6a64',
  Sugerencia: '#107c70',
  Suggestion: '#107c70',
  Aprecio: '#228b22',
  Appreciation: '#228b22',
  Rendimiento: '#cc785c',
  Performance: '#cc785c',
  Junk: '#8e8b82',
  Basura: '#8e8b82',
  Generic: '#64748B',
  Genérico: '#64748B',
}

// ─── Colores de fondo semitransparente (para highlights en texto) ─────────────

export const LABEL_BG_COLORS: Record<string, string> = {
  Bug:         'rgba(198, 69, 69, 0.24)',
  Balance:     'rgba(212, 160, 23, 0.15)',
  Criticism:   'rgba(108, 106, 100, 0.15)',
  Suggestion:  'rgba(16, 124, 112, 0.15)',
  Appreciation:'rgba(34, 139, 34, 0.15)',
  Performance: 'rgba(204, 120, 92, 0.15)',
  Junk:        'rgba(142, 139, 130, 0.15)',
  Generic:     'rgba(100, 116, 139, 0.15)',
}

// ─── Colores de texto ─────────────────────────────────────────────────────────

export const LABEL_TEXT_COLORS: Record<string, string> = {
  Bug: '#c64545',
  Balance: '#a67d0a',
  Crítica: '#6c6a64',
  Criticism: '#6c6a64',
  Sugerencia: '#107c70',
  Suggestion: '#107c70',
  Aprecio: '#228b22',
  Appreciation: '#228b22',
  Rendimiento: '#cc785c',
  Performance: '#cc785c',
  Junk: '#6e6b62',
  Basura: '#6e6b62',
  Generic: '#475569',
  Genérico: '#475569',
}

// ─── Helpers con fallback incorporado ─────────────────────────────────────────

/** Color sólido de la label (para badges/bordes). Nunca devuelve undefined. */
export function labelColor(label: string): string {
  const canonical = HUMAN_LABEL_NORMALIZE[label] ?? label
  return LABEL_COLORS[canonical] ?? LABEL_COLORS[label] ?? 'var(--color-muted)'
}

/** Color de fondo semitransparente (para highlights de texto). Nunca devuelve undefined. */
export function labelBgColor(label: string): string {
  const canonical = HUMAN_LABEL_NORMALIZE[label] ?? label
  return LABEL_BG_COLORS[canonical] ?? LABEL_BG_COLORS[label] ?? 'transparent'
}

/** Color de texto sobre fondo highlight. Nunca devuelve undefined. */
export function labelTextColor(label: string): string {
  const canonical = HUMAN_LABEL_NORMALIZE[label] ?? label
  return LABEL_TEXT_COLORS[canonical] ?? LABEL_TEXT_COLORS[label] ?? 'inherit'
}

export function translateLabel(label: string, lang: 'es' | 'en' = 'es'): string {
  if (lang === 'en') return LABEL_MAP_EN[label] || label
  return LABEL_MAP_ES[label] || label
}

export function isLowConfidence(confidenceScores: Record<string, number | undefined>): boolean {
  const scores = Object.values(confidenceScores).filter((s): s is number => s !== undefined)
  if (scores.length === 0) return true
  const maxConf = Math.max(...scores)
  return maxConf < 0.6
}
