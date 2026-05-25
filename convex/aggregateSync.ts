import {
  aggMsgsTotal,
  aggMsgsLowConf,
  aggMsgsByLabel,
  sourceAggregateFor,
  labelNamespace,
  labelEntryId,
  isActive,
} from './aggregates'
import type { Doc } from './_generated/dataModel'

type MessageDoc = Doc<'messages'>

/**
 * Llamar después de insertar un mensaje nuevo.
 * Inserta el doc en todos los aggregates aplicables.
 */
export async function onMessageInserted(ctx: any, doc: MessageDoc) {
  if (!isActive(doc)) return

  await aggMsgsTotal.insert(ctx, doc)

  if (doc.low_confidence) {
    await aggMsgsLowConf.insert(ctx, doc)
  }

  const src = sourceAggregateFor(doc.source_type)
  if (src) await src.insert(ctx, doc)

  // Etiquetas: priorizamos human_labels si existe, si no labels de ML
  const labels = (doc.human_labels ?? doc.labels ?? []) as string[]
  for (const label of labels) {
    await aggMsgsByLabel.insertIfDoesNotExist(ctx, {
      namespace: labelNamespace(doc.game_id, label),
      key: doc.timestamp,
      id: labelEntryId(doc._id, label),
    })
  }
}

/**
 * Llamar antes de borrar / patchear un mensaje.
 * Quita el doc de todos los aggregates donde estaba.
 * `oldDoc` debe ser el estado ANTES del patch.
 */
export async function onMessageRemoved(ctx: any, oldDoc: MessageDoc) {
  if (!isActive(oldDoc)) return

  await aggMsgsTotal.deleteIfExists(ctx, oldDoc)
  if (oldDoc.low_confidence) {
    await aggMsgsLowConf.deleteIfExists(ctx, oldDoc)
  }
  const src = sourceAggregateFor(oldDoc.source_type)
  if (src) await src.deleteIfExists(ctx, oldDoc)

  const labels = (oldDoc.human_labels ?? oldDoc.labels ?? []) as string[]
  for (const label of labels) {
    await aggMsgsByLabel.deleteIfExists(ctx, {
      namespace: labelNamespace(oldDoc.game_id, label),
      key: oldDoc.timestamp,
      id: labelEntryId(oldDoc._id, label),
    })
  }
}

/**
 * Llamar cuando un mensaje cambia de estado (low_confidence, discarded, human_labels).
 * Aplica el delta.
 */
export async function onMessageUpdated(
  ctx: any,
  oldDoc: MessageDoc,
  newDoc: MessageDoc,
) {
  const wasActive = isActive(oldDoc)
  const isNowActive = isActive(newDoc)

  // Si pasa de activo a descartado o viceversa, recalcular todo
  if (wasActive && !isNowActive) {
    await onMessageRemoved(ctx, oldDoc)
    return
  }
  if (!wasActive && isNowActive) {
    await onMessageInserted(ctx, newDoc)
    return
  }
  if (!wasActive && !isNowActive) return

  // Ambos activos: comparar low_confidence y labels
  if (oldDoc.low_confidence && !newDoc.low_confidence) {
    await aggMsgsLowConf.deleteIfExists(ctx, oldDoc)
  } else if (!oldDoc.low_confidence && newDoc.low_confidence) {
    await aggMsgsLowConf.insert(ctx, newDoc)
  }

  // Etiquetas: diff
  const oldLabels = new Set((oldDoc.human_labels ?? oldDoc.labels ?? []) as string[])
  const newLabels = new Set((newDoc.human_labels ?? newDoc.labels ?? []) as string[])

  for (const label of oldLabels) {
    if (!newLabels.has(label)) {
      await aggMsgsByLabel.deleteIfExists(ctx, {
        namespace: labelNamespace(oldDoc.game_id, label),
        key: oldDoc.timestamp,
        id: labelEntryId(oldDoc._id, label),
      })
    }
  }
  for (const label of newLabels) {
    if (!oldLabels.has(label)) {
      await aggMsgsByLabel.insertIfDoesNotExist(ctx, {
        namespace: labelNamespace(newDoc.game_id, label),
        key: newDoc.timestamp,
        id: labelEntryId(newDoc._id, label),
      })
    }
  }
}
