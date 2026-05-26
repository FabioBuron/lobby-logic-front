import { describe, it, expect } from 'vitest'
import {
  ALL_LABELS,
  ANALYTIC_LABELS,
  ALERT_VOLUME_LABELS,
  HUMAN_LABEL_NORMALIZE,
  LABEL_COLORS,
  LABEL_BG_COLORS,
  LABEL_TEXT_COLORS,
  labelColor,
  labelBgColor,
  labelTextColor,
  translateLabel,
  isLowConfidence,
} from '../labels'

// ─── Arrays canónicos ─────────────────────────────────────────────────────────

describe('ALL_LABELS', () => {
  it('contains exactly 8 PascalCase EN labels', () => {
    expect(ALL_LABELS).toHaveLength(8)
    expect(ALL_LABELS).toContain('Bug')
    expect(ALL_LABELS).toContain('Balance')
    expect(ALL_LABELS).toContain('Criticism')
    expect(ALL_LABELS).toContain('Suggestion')
    expect(ALL_LABELS).toContain('Appreciation')
    expect(ALL_LABELS).toContain('Performance')
    expect(ALL_LABELS).toContain('Junk')
    expect(ALL_LABELS).toContain('Generic')
  })

  it('has no Spanish or lowercase variants', () => {
    for (const l of ALL_LABELS) {
      expect(l[0]).toBe(l[0].toUpperCase()) // first char uppercase
      expect(l).not.toContain('í')
      expect(l).not.toContain('é')
    }
  })
})

describe('ANALYTIC_LABELS', () => {
  it('contains 6 labels without Junk and Generic', () => {
    expect(ANALYTIC_LABELS).toHaveLength(6)
    expect(ANALYTIC_LABELS).not.toContain('Junk')
    expect(ANALYTIC_LABELS).not.toContain('Generic')
  })

  it('is a subset of ALL_LABELS', () => {
    for (const l of ANALYTIC_LABELS) {
      expect(ALL_LABELS).toContain(l)
    }
  })
})

describe('ALERT_VOLUME_LABELS', () => {
  it('contains all 8 labels including Junk and Generic', () => {
    expect(ALERT_VOLUME_LABELS).toContain('Junk')
    expect(ALERT_VOLUME_LABELS).toContain('Generic')
    expect(ALERT_VOLUME_LABELS).toHaveLength(8)
  })
})

// ─── HUMAN_LABEL_NORMALIZE (Bug #2) ──────────────────────────────────────────

describe('HUMAN_LABEL_NORMALIZE', () => {
  it('normalizes Spanish labels to PascalCase EN', () => {
    expect(HUMAN_LABEL_NORMALIZE['Crítica']).toBe('Criticism')
    expect(HUMAN_LABEL_NORMALIZE['Sugerencia']).toBe('Suggestion')
    expect(HUMAN_LABEL_NORMALIZE['Aprecio']).toBe('Appreciation')
    expect(HUMAN_LABEL_NORMALIZE['Rendimiento']).toBe('Performance')
    expect(HUMAN_LABEL_NORMALIZE['Basura']).toBe('Junk')
    expect(HUMAN_LABEL_NORMALIZE['Genérico']).toBe('Generic')
  })

  it('is idempotent for EN labels already in PascalCase', () => {
    expect(HUMAN_LABEL_NORMALIZE['Bug']).toBe('Bug')
    expect(HUMAN_LABEL_NORMALIZE['Criticism']).toBe('Criticism')
    expect(HUMAN_LABEL_NORMALIZE['Suggestion']).toBe('Suggestion')
    expect(HUMAN_LABEL_NORMALIZE['Appreciation']).toBe('Appreciation')
    expect(HUMAN_LABEL_NORMALIZE['Performance']).toBe('Performance')
    expect(HUMAN_LABEL_NORMALIZE['Junk']).toBe('Junk')
    expect(HUMAN_LABEL_NORMALIZE['Generic']).toBe('Generic')
  })

  it('covers every ALL_LABELS entry', () => {
    // Every canonical EN label must be reachable through HUMAN_LABEL_NORMALIZE
    const values = new Set(Object.values(HUMAN_LABEL_NORMALIZE))
    for (const l of ALL_LABELS) {
      expect(values).toContain(l)
    }
  })

  it('returns undefined for unknown labels (ensuring filter step works)', () => {
    // The labelMessage handler does: .map().filter(Boolean)
    // Unknown labels should be undefined → filtered out
    expect(HUMAN_LABEL_NORMALIZE['unknownLabel']).toBeUndefined()
  })
})

// ─── LABEL_COLORS ─────────────────────────────────────────────────────────────

describe('LABEL_COLORS', () => {
  it('has entries for all ALL_LABELS', () => {
    for (const l of ALL_LABELS) {
      expect(LABEL_COLORS[l]).toBeDefined()
    }
  })

  it('has no double # bug (from review/page.tsx)', () => {
    for (const color of Object.values(LABEL_COLORS)) {
      expect(color).not.toContain('##')
    }
  })

  it('has Genérico entry (was missing)', () => {
    expect(LABEL_COLORS['Genérico']).toBeDefined()
  })
})

// ─── LABEL_BG_COLORS ─────────────────────────────────────────────────────────

describe('LABEL_BG_COLORS', () => {
  it('has rgba values with alpha for all ALL_LABELS (EN)', () => {
    for (const l of ALL_LABELS) {
      expect(LABEL_BG_COLORS[l]).toMatch(/^rgba\(/)
    }
  })

  it('Junk and Generic are included (were missing in HighlightedText)', () => {
    expect(LABEL_BG_COLORS['Junk']).toBeDefined()
    expect(LABEL_BG_COLORS['Generic']).toBeDefined()
  })
})

// ─── LABEL_TEXT_COLORS ────────────────────────────────────────────────────────

describe('LABEL_TEXT_COLORS', () => {
  it('has entries for all ALL_LABELS', () => {
    for (const l of ALL_LABELS) {
      expect(LABEL_TEXT_COLORS[l]).toBeDefined()
    }
  })

  it('Junk and Generic are included (were missing)', () => {
    expect(LABEL_TEXT_COLORS['Junk']).toBeDefined()
    expect(LABEL_TEXT_COLORS['Generic']).toBeDefined()
  })
})

// ─── Helpers con fallback (Bug #8) ───────────────────────────────────────────

describe('labelColor()', () => {
  it('returns the correct color for known labels', () => {
    expect(labelColor('Bug')).toBe(LABEL_COLORS['Bug'])
    expect(labelColor('Generic')).toBe(LABEL_COLORS['Generic'])
  })

  it('returns var(--color-muted) as fallback for unknown labels — never undefined', () => {
    expect(labelColor('unknownLabel')).toBe('var(--color-muted)')
    expect(labelColor('')).toBe('var(--color-muted)')
  })
})

describe('labelBgColor()', () => {
  it('returns rgba color for known labels', () => {
    expect(labelBgColor('Bug')).toMatch(/^rgba\(/)
    expect(labelBgColor('Junk')).toMatch(/^rgba\(/)
    expect(labelBgColor('Generic')).toMatch(/^rgba\(/)
  })

  it('returns transparent as fallback — never undefined', () => {
    expect(labelBgColor('unknownLabel')).toBe('transparent')
    expect(labelBgColor('')).toBe('transparent')
  })
})

describe('labelTextColor()', () => {
  it('returns a text color for known labels', () => {
    expect(labelTextColor('Bug')).toBe(LABEL_TEXT_COLORS['Bug'])
    expect(labelTextColor('Junk')).toBe(LABEL_TEXT_COLORS['Junk'])
  })

  it('returns inherit as fallback — never undefined', () => {
    expect(labelTextColor('unknownLabel')).toBe('inherit')
  })
})

// ─── translateLabel ───────────────────────────────────────────────────────────

describe('translateLabel()', () => {
  it('translates EN → ES by default', () => {
    expect(translateLabel('Bug')).toBe('Bug')
    expect(translateLabel('Criticism')).toBe('Crítica')
    expect(translateLabel('Suggestion')).toBe('Sugerencia')
    expect(translateLabel('Junk')).toBe('Basura')
    expect(translateLabel('Generic')).toBe('Genérico')
  })

  it('returns EN → EN when lang=en', () => {
    expect(translateLabel('Criticism', 'en')).toBe('Criticism')
    expect(translateLabel('Junk', 'en')).toBe('Junk')
  })

  it('falls back to the original label if not found', () => {
    expect(translateLabel('unknownLabel')).toBe('unknownLabel')
    expect(translateLabel('unknownLabel', 'en')).toBe('unknownLabel')
  })
})

// ─── isLowConfidence ─────────────────────────────────────────────────────────

describe('isLowConfidence()', () => {
  it('returns true when max score < 0.6', () => {
    expect(isLowConfidence({ Bug: 0.55, Junk: 0.3 })).toBe(true)
  })

  it('returns false when max score >= 0.6', () => {
    expect(isLowConfidence({ Bug: 0.8, Junk: 0.1 })).toBe(false)
  })

  it('returns true when scores object is empty', () => {
    expect(isLowConfidence({})).toBe(true)
  })

  it('ignores undefined values', () => {
    expect(isLowConfidence({ Bug: undefined, Junk: 0.7 })).toBe(false)
    expect(isLowConfidence({ Bug: undefined })).toBe(true)
  })
})

// ─── Integración: flujo completo del ingest ───────────────────────────────────

describe('label normalization pipeline simulation (Bug #1 + #2)', () => {
  // Simula lo que hace SCORE_KEYS en http.ts
  const SCORE_KEYS: Record<string, string> = {
    appreciation: 'Appreciation', balance: 'Balance', bug: 'Bug',
    criticism: 'Criticism', junk: 'Junk', performance: 'Performance',
    suggestion: 'Suggestion', generic: 'Generic',
    Appreciation: 'Appreciation', Balance: 'Balance', Bug: 'Bug',
    Criticism: 'Criticism', Junk: 'Junk', Performance: 'Performance',
    Suggestion: 'Suggestion', Generic: 'Generic',
  }

  function normalizeChunkLabels(labels: string[]): string[] {
    return labels.map(l => SCORE_KEYS[l] ?? l)
  }

  it('Bug #1: normalizes lowercase ML labels to PascalCase EN', () => {
    const mlLabels = ['bug', 'criticism', 'junk', 'generic']
    const normalized = normalizeChunkLabels(mlLabels)
    expect(normalized).toEqual(['Bug', 'Criticism', 'Junk', 'Generic'])
  })

  it('Bug #1: is idempotent for already-normalized labels', () => {
    const already = ['Bug', 'Criticism']
    expect(normalizeChunkLabels(already)).toEqual(['Bug', 'Criticism'])
  })

  it('Bug #2: HUMAN_LABEL_NORMALIZE converts ES UI labels to EN before persist', () => {
    const fromReviewUI = ['Crítica', 'Bug', 'Sugerencia']
    const normalized = fromReviewUI
      .map(l => HUMAN_LABEL_NORMALIZE[l])
      .filter((l): l is string => Boolean(l))
    expect(normalized).toEqual(['Criticism', 'Bug', 'Suggestion'])
  })

  it('Bug #2: unknown labels are filtered out (not persisted as garbage)', () => {
    const withUnknown = ['Crítica', 'unknownSpanish']
    const normalized = withUnknown
      .map(l => HUMAN_LABEL_NORMALIZE[l])
      .filter((l): l is string => Boolean(l))
    expect(normalized).toEqual(['Criticism'])
  })

  it('after both fixes, labelBgColor always returns a color (no empty highlights)', () => {
    const allFinalLabels = ['Bug', 'Balance', 'Criticism', 'Suggestion', 'Appreciation', 'Performance', 'Junk', 'Generic']
    for (const l of allFinalLabels) {
      const bg = labelBgColor(l)
      expect(bg).not.toBe(undefined)
      expect(bg.length).toBeGreaterThan(0)
      // Should be a valid rgba, not transparent fallback
      expect(bg).not.toBe('transparent')
    }
  })
})
