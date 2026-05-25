import { TableAggregate } from '@convex-dev/aggregate'
import { components } from './_generated/api'
import type { DataModel, Doc } from './_generated/dataModel'

type MessageDoc = Doc<'messages'>

// Total: solo cuenta mensajes con discarded != true
export const aggMsgsTotal = new TableAggregate<{
  Namespace: number       // game_id
  Key: number              // timestamp (para ventanas temporales)
  DataModel: DataModel
  TableName: 'messages'
}>(components.msgsTotal, {
  namespace: (doc) => doc.game_id,
  sortKey: (doc) => doc.timestamp,
})

// Low confidence: solo cuenta mensajes con low_confidence=true y discarded != true
export const aggMsgsLowConf = new TableAggregate<{
  Namespace: number
  Key: number
  DataModel: DataModel
  TableName: 'messages'
}>(components.msgsLowConf, {
  namespace: (doc) => doc.game_id,
  sortKey: (doc) => doc.timestamp,
})

// Por fuente: misma estructura, namespaceFiltered por source_type
export const aggMsgsDiscord = new TableAggregate<{
  Namespace: number
  Key: number
  DataModel: DataModel
  TableName: 'messages'
}>(components.msgsDiscord, {
  namespace: (doc) => doc.game_id,
  sortKey: (doc) => doc.timestamp,
})

export const aggMsgsSteam = new TableAggregate<{
  Namespace: number
  Key: number
  DataModel: DataModel
  TableName: 'messages'
}>(components.msgsSteam, {
  namespace: (doc) => doc.game_id,
  sortKey: (doc) => doc.timestamp,
})

export const aggMsgsReddit = new TableAggregate<{
  Namespace: number
  Key: number
  DataModel: DataModel
  TableName: 'messages'
}>(components.msgsReddit, {
  namespace: (doc) => doc.game_id,
  sortKey: (doc) => doc.timestamp,
})

// Por etiqueta: el namespace es [game_id, label] codificado como string
// Una fila por (mensaje, etiqueta), insertada N veces si el mensaje tiene N labels.
// Para esto usamos DirectAggregate (no atado a una tabla concreta).
import { DirectAggregate } from '@convex-dev/aggregate'

export const aggMsgsByLabel = new DirectAggregate<{
  Namespace: string  // `${game_id}|${label}`
  Key: number         // timestamp del mensaje (para ventanas temporales)
  Id: string          // `${messageId}|${label}` único
}>(components.msgsByLabel)

// Helpers para serializar/deserializar namespace y id
export function labelNamespace(game_id: number, label: string): string {
  return `${game_id}|${label}`
}

export function labelEntryId(messageId: string, label: string): string {
  return `${messageId}|${label}`
}

// Devuelve true si el mensaje debe contar para los aggregates "activos"
export function isActive(doc: MessageDoc): boolean {
  return doc.discarded !== true
}

export function sourceAggregateFor(sourceType: string) {
  switch (sourceType) {
    case 'discord': return aggMsgsDiscord
    case 'steam':   return aggMsgsSteam
    case 'reddit':  return aggMsgsReddit
    default:        return null
  }
}
