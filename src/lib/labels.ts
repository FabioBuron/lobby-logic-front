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
}

export const LABEL_TEXT_COLORS: Record<string, string> = {
  Bug: '#ffffff',
  Balance: '#2d2d2d',
  Crítica: '#ffffff',
  Criticism: '#ffffff',
  Sugerencia: '#ffffff',
  Suggestion: '#ffffff',
  Aprecio: '#ffffff',
  Appreciation: '#ffffff',
  Rendimiento: '#ffffff',
  Performance: '#ffffff',
  Junk: '#ffffff',
  Basura: '#ffffff',
  Generic: '#ffffff',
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
