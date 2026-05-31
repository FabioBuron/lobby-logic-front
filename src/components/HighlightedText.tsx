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
    // 1. Limpiar defensivamente cualquier prefijo del canal [#nombre-canal] en el texto completo
    const cleanFullText = fullText.replace(/^\[#[^\]]+\]\s*/, '')

    const DELIMITER = "---MSG_SEP---"
    const cleanText = (txt: string, shouldTrim = false) => {
      const cleaned = txt
        .replace(new RegExp(DELIMITER, 'g'), ' ')
        .replace(/\s+/g, ' ')
      return shouldTrim ? cleaned.trim() : cleaned
    }

    if (!chunks || chunks.length === 0) {
      return <span>{cleanText(cleanFullText, true)}</span>
    }

    // 2. Ordenar chunks por índice y desdoblar los que contengan el delimitador literal para evitar duplicaciones
    const expandedChunks: typeof chunks = []
    let virtualIdCounter = 0

    const sortedRawChunks = [...chunks].sort((a, b) => a.chunk_index - b.chunk_index)

    sortedRawChunks.forEach(c => {
      const cleanChunkText = c.chunk_text.replace(/^\[#[^\]]+\]\s*/, '')
      
      if (cleanChunkText.includes(DELIMITER)) {
        const parts = cleanChunkText.split(DELIMITER)
        parts.forEach((part) => {
          if (part.trim().length > 0) {
            expandedChunks.push({
              ...c,
              _id: `${c._id}-v-${virtualIdCounter++}`,
              chunk_text: part,
            })
          }
        })
      } else {
        expandedChunks.push({
          ...c,
          chunk_text: cleanChunkText
        })
      }
    })

    const sortedChunks = expandedChunks

    const hasFilter = activeLabels.length > 0

    // Identificar chunks que coinciden con el filtro
    const matchingChunkIds = new Set(
      sortedChunks
        .filter(c => !hasFilter || c.labels.some((l: string) => activeLabels.includes(l)))
        .map(c => c._id)
    )

    // Calcular las posiciones absolutas de cada chunk en cleanFullText
    let currentSearchPos = 0
    const chunksWithPositions = sortedChunks.map(chunk => {
      const startPos = cleanFullText.indexOf(chunk.chunk_text, currentSearchPos)
      if (startPos !== -1) {
        currentSearchPos = startPos + chunk.chunk_text.length
      }
      return {
        ...chunk,
        startPos: startPos !== -1 ? startPos : 0
      }
    })

    // Encontrar el pivot chunk (el primer chunk con etiquetas de activeLabelNames) para fallbacks
    const activeLabelNames = ['Bug', 'Balance', 'Criticism', 'Suggestion', 'Appreciation', 'Performance']
    let pivotChunkIndex = sortedChunks.length - 1
    for (let i = 0; i < sortedChunks.length; i++) {
      const hasActiveLabel = sortedChunks[i].labels.some(l => activeLabelNames.includes(l))
      if (hasActiveLabel) {
        pivotChunkIndex = i
        break
      }
    }

    const pivotChunk = chunksWithPositions[pivotChunkIndex]
    const pivotPos = pivotChunk.startPos

    // ─── PARSEO DE MENSAJES Y CONTEXTOS CON EL NUEVO DELIMITADOR INMUNE ───
    let parsedMessages: string[] = []
    let splitIndices: number[] = [] // Posiciones exactas de inicio de cada mensaje

    if (cleanFullText.includes(DELIMITER)) {
      const rawParts = cleanFullText.split(DELIMITER)
      let currentOffset = 0
      
      rawParts.forEach((part, index) => {
        const cleanPart = part.trim()
        if (cleanPart.length > 0 || index === rawParts.length - 1) {
          const startIdx = cleanPart.length > 0 
            ? cleanFullText.indexOf(cleanPart, currentOffset)
            : cleanFullText.indexOf(part, currentOffset)
          parsedMessages.push(cleanPart)
          splitIndices.push(startIdx !== -1 ? startIdx : currentOffset)
          currentOffset = startIdx !== -1 
            ? startIdx + (cleanPart.length > 0 ? cleanPart.length : part.length) 
            : currentOffset
        }
      })
    } else {
      // FALLBACK RETROCOMPATIBLE: delimitar usando la última comilla antes del pivot chunk
      const lastQuoteBeforePivot = pivotPos !== -1 ? cleanFullText.lastIndexOf('"', pivotPos) : -1
      
      if (lastQuoteBeforePivot !== -1) {
        parsedMessages = [
          cleanFullText.substring(0, lastQuoteBeforePivot + 1).trim(),
          cleanFullText.substring(lastQuoteBeforePivot + 1).trim()
        ]
        splitIndices = [0, lastQuoteBeforePivot + 1]
      } else {
        parsedMessages = [cleanFullText]
        splitIndices = [0]
      }
    }

    const splitIndex = splitIndices[splitIndices.length - 1] ?? 0
    const historyChunks = chunksWithPositions.filter(c => c.startPos < splitIndex)
    const currentChunks = chunksWithPositions.filter(c => c.startPos >= splitIndex)

    const historyText = cleanFullText.substring(0, splitIndex).trim()
    const currentText = cleanFullText.substring(splitIndex).trim()

    // Helper genérico para renderizar una lista de chunks con resaltados
    function renderChunkList(
      textSegment: string,
      chunksSegment: typeof chunksWithPositions,
      baseOffset: number
    ) {
      const elements: React.ReactNode[] = []
      let currentIndex = 0

      for (const chunk of chunksSegment) {
        const relativeIndex = chunk.startPos - baseOffset

        if (relativeIndex < 0 || relativeIndex > textSegment.length) {
          elements.push(<span key={`fallback-${chunk._id}`}>{cleanText(chunk.chunk_text)}</span>)
          continue
        }

        if (relativeIndex > currentIndex) {
          elements.push(
            <span key={`text-${currentIndex}`}>
              {cleanText(textSegment.substring(currentIndex, relativeIndex))}
            </span>
          )
        }

        const isMatch = matchingChunkIds.has(chunk._id)
        const isLowConf = isLowConfidence(chunk.confidence_scores)
        const shouldHighlightLowConf = highlightLowConfidence && isLowConf
        const shouldHighlightLabel = hasFilter ? isMatch : chunk.labels.length > 0

        if (shouldHighlightLowConf) {
          elements.push(
            <span
              key={chunk._id}
              style={{
                backgroundColor: 'rgba(212, 160, 23, 0.25)',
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
              {cleanText(chunk.chunk_text)}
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
              {cleanText(chunk.chunk_text)}
            </span>
          )
        } else {
          elements.push(
            <span key={chunk._id}>
              {cleanText(chunk.chunk_text)}
            </span>
          )
        }

        currentIndex = relativeIndex + chunk.chunk_text.length
      }

      if (currentIndex < textSegment.length) {
        elements.push(
          <span key="text-end">
            {cleanText(textSegment.substring(currentIndex))}
          </span>
        )
      }

      return elements
    }

    // ─── MODO COLAPSADO CON FILTRO ACTIVO ───
    if (hasFilter && !isExpanded) {
      const filteredElements: React.ReactNode[] = []
      const matchingChunks = sortedChunks.filter(c => matchingChunkIds.has(c._id))

      if (matchingChunks.length === 0) return <span>{cleanText(cleanFullText)}</span>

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
            {cleanText(chunk.chunk_text)}
          </span>
        )
      })
      return filteredElements
    }

    // ─── MODO COLAPSADO STANDARD (SIN FILTRO ACTIVO) ───
    if (!isExpanded) {
      const elements: React.ReactNode[] = []

      // Si hay historial, agregamos una colita en gris para dar contexto
      if (splitIndex > 0 && historyText.length > 0) {
        // Limpiamos cualquier rastro del delimitador de mensajes para evitar que se pinte literal
        const cleanHistoryText = cleanText(historyText)

        const truncatedContext = cleanHistoryText.length > 60 
          ? '... ' + cleanHistoryText.substring(cleanHistoryText.length - 60) 
          : cleanHistoryText

        elements.push(
          <span key="context-tail" style={{ color: 'var(--color-muted)', marginRight: '4px' }}>
            {truncatedContext}
          </span>
        )
      }

      // Renderizar la lista de chunks que pertenecen al mensaje nuevo completo
      elements.push(...renderChunkList(currentText, currentChunks, splitIndex))
      return elements
    }

    // ─── MODO EXPANDIDO (MOSTRAR HISTORIAL Y MENSAJE SEPARADOS PREMIUM) ───
    if (splitIndex > 0 && parsedMessages.length > 1) {
      const historyParts = parsedMessages.slice(0, parsedMessages.length - 1)
      const currentPartText = parsedMessages[parsedMessages.length - 1]
      const currentPartOffset = splitIndices[parsedMessages.length - 1]

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {/* Bloque superior: Historial de mensajes anteriores en el canal */}
          <div style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderLeft: '3px solid var(--color-muted-soft)',
            borderRadius: 'var(--rounded-md)',
            padding: 'var(--space-sm) var(--space-md)',
            fontSize: '0.9em',
            color: 'var(--color-muted)',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-sm)',
          }}>
            <div style={{
              fontWeight: 700,
              fontSize: '0.78em',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              color: 'var(--color-muted-soft)',
              marginBottom: '2px',
            }}>
              HISTORIAL DE CONTEXTO ANTERIOR
            </div>
            {historyParts.map((histText, idx) => {
              const startOffset = splitIndices[idx]
              const endOffset = splitIndices[idx + 1] ?? splitIndex
              const histChunks = chunksWithPositions.filter(c => c.startPos >= startOffset && c.startPos < endOffset)
              
              return (
                <div 
                  key={`hist-${idx}`} 
                  style={{ 
                    paddingBottom: idx < historyParts.length - 1 ? 'var(--space-xs)' : 0,
                    borderBottom: idx < historyParts.length - 1 ? '1px dashed var(--color-hairline)' : 'none',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6
                  }}
                >
                  {renderChunkList(histText, histChunks, startOffset)}
                </div>
              )
            })}
          </div>

          {/* Bloque inferior: Mensaje actual analizado */}
          <div>
            <div style={{
              fontWeight: 700,
              fontSize: '0.85em',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: 'var(--space-xs)',
              color: 'var(--color-primary)',
            }}>
              MENSAJE ACTUAL ANALIZADO
            </div>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
              {renderChunkList(currentPartText, currentChunks, currentPartOffset)}
            </div>
          </div>
        </div>
      )
    }

    // Si no hay historial, renderizar directamente de forma limpia
    return (
      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
        {renderChunkList(cleanFullText, currentChunks, 0)}
      </div>
    )

  }, [chunks, fullText, isExpanded, activeLabels, highlightLowConfidence, language])

  return (
    <div style={{ 
      lineHeight: 1.65,
      wordBreak: 'break-word'
    }}>
      {content}
    </div>
  )
}
