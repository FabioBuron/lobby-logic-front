import { describe, it, expect } from 'vitest'
import { translateLabel } from '@/lib/labels'

describe('Labels Utilities', () => {
  describe('translateLabel', () => {
    it('should translate Bug to Bug in Spanish', () => {
      expect(translateLabel('Bug', 'es')).toBe('Bug')
    })

    it('should translate Criticism to Crítica in Spanish', () => {
      expect(translateLabel('Criticism', 'es')).toBe('Crítica')
    })

    it('should translate Criticism to Criticism in English', () => {
      expect(translateLabel('Criticism', 'en')).toBe('Criticism')
    })

    it('should return original label if not in map', () => {
      expect(translateLabel('UnknownLabel', 'es')).toBe('UnknownLabel')
    })
  })
})
