'use client'

import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { useMemo } from 'react'
import { translateLabel, isLowConfidence } from '@/lib/labels'

const LABEL_COLORS: Record<string, string> = {
  Bug: 'rgba(198, 69, 69, 0.15)',
  Balance: 'rgba(212, 160, 23, 0.15)',
  Crítica: 'rgba(110, 102, 94, 0.15)',
  Sugerencia: 'rgba(93, 184, 166, 0.15)',
  Aprecio: 'rgba(93, 184, 114, 0.15)',
  Rendimiento: 'rgba(204, 120, 92, 0.15)',
  // Fallbacks para claves en inglés del backend
  Criticism: 'rgba(110, 102, 94, 0.15)',
  Suggestion: 'rgba(93, 184, 166, 0.15)',
  Appreciation: 'rgba(93, 184, 114, 0.15)',
  Performance: 'rgba(204, 120, 92, 0.15)',
}

const LABEL_TEXT_COLORS: Record<string, string> = {
  Bug: '#c64545',
  Balance: '#b8880f',
  Crítica: '#6c6a64',
  Sugerencia: '#3a9a88',
  Aprecio: '#3d9957',
  Rendimiento: '#a9583e',
  // Fallbacks
  Criticism: '#6c6a64',
  Suggestion: '#3a9a88',
  Appreciation: '#3d9957',
  Performance: '#a9583e',
}

interface HighlightedTextProps {
  messageId: string
  fullText: string
  isExpanded?: boolean
  activeLabels?: string[]
  highlightLowConfidence?: boolean
}

export function HighlightedText({ 
  messageId, 
  fullText, 
  isExpanded = false,
  activeLabels = [],
  highlightLowConfidence = false
}: HighlightedTextProps) {
  const chunks = useQuery(api.messages.getChunksForMessage, { messageId: messageId as any })

  const content = useMemo(() => {
    if (!chunks || chunks.length === 0) {
      return <span>{fullText}</span>
    }

    const hasFilter = activeLabels.length > 0
    const sortedChunks = [...chunks].sort((a, b) => a.chunk_index - b.chunk_index)

    // Identificar chunks que coinciden con el filtro
    const matchingChunkIds = new Set(
      chunks
        .filter(c => !hasFilter || c.labels.some((l: string) => activeLabels.includes(l)))
        .map(c => c._id)
    )

    // ─── MODO COLAPSADO CON FILTRO ACTIVO ───
    if (hasFilter && !isExpanded) {
      const filteredElements: React.ReactNode[] = []
      const matchingChunks = sortedChunks.filter(c => matchingChunkIds.has(c._id))

      if (matchingChunks.length === 0) return <span>{fullText}</span>

      matchingChunks.forEach((chunk, i) => {
        if (i > 0) filteredElements.push(<span key={`sep-${i}`} style={{ color: 'var(--color-muted)', margin: '0 8px' }}>...</span>)
        
        const primaryLabel = chunk.labels.find((l: string) => activeLabels.includes(l)) || chunk.labels[0]
        const translated = translateLabel(primaryLabel)
        const textColor = LABEL_TEXT_COLORS[translated] || LABEL_TEXT_COLORS[primaryLabel] || 'inherit'
        
        filteredElements.push(
          <span
            key={chunk._id}
            style={{
              backgroundColor: LABEL_COLORS[translated] || LABEL_COLORS[primaryLabel] || 'transparent',
              color: textColor,
              padding: '1px 3px',
              borderRadius: 'var(--rounded-sm)',
              borderBottom: `2px solid ${textColor}40`,
              fontWeight: 600,
            }}
          >
            {chunk.chunk_text}
          </span>
        )
      })
      return filteredElements
    }

    // ─── MODO EXPANDIDO O SIN FILTRO ───
    const elements: React.ReactNode[] = []
    let currentIndex = 0

    for (const chunk of sortedChunks) {
      const index = fullText.indexOf(chunk.chunk_text, currentIndex)
      
      if (index !== -1) {
        if (index > currentIndex) {
          elements.push(
            <span key={`text-${currentIndex}`}>
              {fullText.substring(currentIndex, index)}
            </span>
          )
        }

        const isMatch = matchingChunkIds.has(chunk._id)
        const isLowConf = isLowConfidence(chunk.confidence_scores)
        
        // Si estamos en revisión, queremos resaltar especialmente lo que tiene baja confianza
        const shouldHighlightLowConf = highlightLowConfidence && isLowConf
        const shouldHighlightLabel = hasFilter ? isMatch : chunk.labels.length > 0

        if (shouldHighlightLowConf) {
          elements.push(
            <span
              key={chunk._id}
              style={{
                backgroundColor: 'rgba(212, 160, 23, 0.25)', // Color ámbar de advertencia
                color: '#b8880f',
                padding: '1px 3px',
                margin: '0 1px',
                borderRadius: 'var(--rounded-sm)',
                borderBottom: '2px solid #d4a017',
                fontWeight: 600,
                lineHeight: 1.65,
                boxDecorationBreak: 'clone',
                WebkitBoxDecorationBreak: 'clone',
              }}
            >
              {chunk.chunk_text}
            </span>
          )
        } else if (shouldHighlightLabel) {
          const labelToShow = hasFilter 
            ? (chunk.labels.find((l: string) => activeLabels.includes(l)) || chunk.labels[0])
            : chunk.labels[0]
            
          const translated = translateLabel(labelToShow)
          const bgColor = LABEL_COLORS[translated] || LABEL_COLORS[labelToShow] || 'transparent'
          const textColor = LABEL_TEXT_COLORS[translated] || LABEL_TEXT_COLORS[labelToShow] || 'inherit'

          elements.push(
            <span
              key={chunk._id}
              title={chunk.labels.map(translateLabel).join(', ')}
              style={{
                backgroundColor: bgColor,
                color: textColor,
                padding: '1px 3px',
                margin: '0 1px',
                borderRadius: 'var(--rounded-sm)',
                borderBottom: `1px solid ${textColor}40`,
                lineHeight: 1.65,
                boxDecorationBreak: 'clone',
                WebkitBoxDecorationBreak: 'clone',
              }}
            >
              {chunk.chunk_text}
            </span>
          )
        } else {
          elements.push(<span key={chunk._id}>{chunk.chunk_text}</span>)
        }

        currentIndex = index + chunk.chunk_text.length
      }
    }

    if (currentIndex < fullText.length) {
      elements.push(<span key={`text-end`}>{fullText.substring(currentIndex)}</span>)
    }

    return elements
  }, [chunks, fullText, isExpanded, activeLabels, highlightLowConfidence])

  return (
    <div style={{ 
      lineHeight: 1.65,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word'
    }}>
      {content}
    </div>
  )
}
