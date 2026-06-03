import { describe, it, expect, vi, Mock } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HighlightedText } from './HighlightedText'
import React from 'react'
import { useQuery } from 'convex/react'

// Mock de Convex
vi.mock('convex/react', () => ({
  useQuery: vi.fn(),
}))

// Mock de las traducciones
vi.mock('@/lib/i18n/LocalizationContext', () => ({
  useTranslation: () => ({ language: 'es' }),
}))

// Mock de los labels
vi.mock('@/lib/labels', () => ({
  translateLabel: (l: string) => l,
  labelBgColor: (l: string) => l === 'Bug' ? 'rgba(198, 69, 69, 0.24)' : 'transparent',
  labelTextColor: (l: string) => l === 'Bug' ? '#c64545' : 'inherit',
}))

describe('HighlightedText Component', () => {
  it('renders full text when no chunks are available', () => {
    vi.mocked(useQuery).mockReturnValue(undefined)

    render(
      <HighlightedText
        messageId="msg1"
        fullText="Este es un mensaje de prueba"
        isExpanded={true}
      />
    )

    expect(screen.getByText('Este es un mensaje de prueba')).toBeInTheDocument()
  })

  it('highlights chunks with labels when expanded', () => {
    vi.mocked(useQuery).mockReturnValue([
      {
        _id: 'chunk1',
        chunk_text: 'mensaje de prueba',
        labels: ['Bug'],
        confidence_scores: { Bug: 0.9 },
      },
    ])

    render(
      <HighlightedText
        messageId="msg1"
        fullText="Este es un mensaje de prueba"
        isExpanded={true}
      />
    )

    const highlighted = screen.getByText('mensaje de prueba')
    expect(highlighted).toBeInTheDocument()
    // El color de fondo para Bug según el componente es rgba(198, 69, 69, 0.24)
    expect(highlighted).toHaveStyle('background-color: rgba(198, 69, 69, 0.24)')
  })

  it('highlights chunks with low confidence when highlightLowConfidence is true', () => {
    vi.mocked(useQuery).mockReturnValue([
      {
        _id: 'chunk2',
        chunk_text: 'mensaje de prueba con baja confianza',
        labels: [],
        confidence_scores: {},
        low_confidence: true,
      },
    ])

    render(
      <HighlightedText
        messageId="msg1"
        fullText="Este es un mensaje de prueba con baja confianza"
        isExpanded={true}
        highlightLowConfidence={true}
      />
    )

    const highlighted = screen.getByText('mensaje de prueba con baja confianza')
    expect(highlighted).toBeInTheDocument()
    expect(highlighted.style.backgroundColor).toBe('var(--color-warning-bg)')
    expect(highlighted.style.color).toBe('var(--color-warning-text)')
    expect(highlighted.style.borderBottom).toBe('2px solid var(--color-warning)')
  })

  it('does not highlight chunks with low confidence when highlightLowConfidence is false', () => {
    vi.mocked(useQuery).mockReturnValue([
      {
        _id: 'chunk3',
        chunk_text: 'mensaje de prueba con baja confianza sin highlight',
        labels: [],
        confidence_scores: {},
        low_confidence: true,
      },
    ])

    render(
      <HighlightedText
        messageId="msg1"
        fullText="Este es un mensaje de prueba con baja confianza sin highlight"
        isExpanded={true}
        highlightLowConfidence={false}
      />
    )

    const highlighted = screen.getByText('mensaje de prueba con baja confianza sin highlight')
    expect(highlighted).toBeInTheDocument()
    expect(highlighted).not.toHaveStyle('background-color: var(--color-warning-bg)')
    expect(highlighted).not.toHaveStyle('border-bottom: 2px solid var(--color-warning)')
  })
})
