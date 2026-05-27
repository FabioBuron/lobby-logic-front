'use client'

import { useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { useMemo } from 'react'
import { translateLabel, isLowConfidence, labelBgColor, labelTextColor } from '@/lib/labels'
import { useTranslation } from '@/lib/i18n/LocalizationContext'

interface Props {
  messageId: string
  fullText: string
  isExpanded: boolean
  activeLabels?: string[]
  highlightLowConfidence?: boolean
  /**
   * Chunks ya cargados desde el padre (e.g. listMessages los pre-hidrata).
   * Si se pasan, NO se llama a getChunksForMessage. Si no, se hace fetch.
   */
  preloadedChunks?: Array<{
    _id: string
    chunk_index: number
    chunk_text: string
    labels: string[]
    confidence_scores: any
  }>
}

export function HighlightedText({
  messageId,
  fullText,
  isExpanded,
  activeLabels = [],
  highlightLowConfidence = false,
  preloadedChunks,
}: Props) {
  const { language } = useTranslation()

  // Solo lanzamos la query si no hay preloadedChunks
  const fetchedChunks = useQuery(
    api.messages.getChunksForMessage,
    preloadedChunks ? 'skip' : { messageId: messageId as any },
  )
  const chunks = preloadedChunks ?? fetchedChunks

  const content = useMemo(() => {
    if (!chunks || chunks.length === 0) return <span>{fullText}</span>

    // Ordenar chunks por índice del pipeline
    const sortedChunks = [...chunks].sort((a, b) => a.chunk_index - b.chunk_index)

    const hasFilter = activeLabels.length > 0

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


        filteredElements.push(
          <span
            key={chunk._id}
            style={{
              backgroundColor: labelBgColor(primaryLabel),
              color: labelTextColor(primaryLabel),
              padding: '1px 3px',
              borderRadius: 'var(--rounded-sm)',
              borderBottom: `2px solid ${labelTextColor(primaryLabel)}40`,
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
      // Limpiar prefijo [#canal] si existe para buscar coincidencia en el texto completo
      const cleanChunkText = chunk.chunk_text.replace(/^\[#[^\]]+\]\s*/, '')
      const index = fullText.indexOf(cleanChunkText, currentIndex)

      if (index === -1) {
        // Fallback si el texto está normalizado: pintarlo sin resaltar
        elements.push(<span key={`fallback-${chunk._id}`}>{chunk.chunk_text}</span>)
        continue
      }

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

        elements.push(
          <span
            key={chunk._id}
            style={{
              backgroundColor: labelBgColor(labelToShow),
              color: labelTextColor(labelToShow),
              padding: '1px 3px',
              margin: '0 1px',
              borderRadius: 'var(--rounded-sm)',
              borderBottom: `2px solid ${labelTextColor(labelToShow)}40`,
              fontWeight: 600,
              lineHeight: 1.65,
              boxDecorationBreak: 'clone',
              WebkitBoxDecorationBreak: 'clone',
            }}
          >
            {chunk.chunk_text}
          </span>
        )
      } else {
        elements.push(
          <span key={chunk._id}>
            {chunk.chunk_text}
          </span>
        )
      }

      currentIndex = index + cleanChunkText.length
    }

    // Añadir el resto del texto si queda
    if (currentIndex < fullText.length) {
      elements.push(
        <span key="text-end">
          {fullText.substring(currentIndex)}
        </span>
      )
    }

    return elements
  }, [chunks, fullText, isExpanded, activeLabels, highlightLowConfidence, language])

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
