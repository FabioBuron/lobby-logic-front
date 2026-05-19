import { describe, it, expect } from 'vitest'
import { translateLabel, isLowConfidence } from '@/lib/labels'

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

  describe('isLowConfidence', () => {
    it('should return true if no scores are provided', () => {
      expect(isLowConfidence({})).toBe(true)
    })

    it('should return true if max score is below 0.6', () => {
      expect(isLowConfidence({ Bug: 0.5, Balance: 0.3 })).toBe(true)
    })

    it('should return false if at least one score is 0.6 or above', () => {
      expect(isLowConfidence({ Bug: 0.6, Balance: 0.3 })).toBe(false)
      expect(isLowConfidence({ Bug: 0.9 })).toBe(false)
    })
  })
})
