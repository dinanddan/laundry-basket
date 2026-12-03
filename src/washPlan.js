import { readCare } from './care.js'
import { COLOR_GROUPS } from './data.js'

export function classifyItem(item) {
  const { washMode, maxTemperature } = readCare(item)
  if (washMode === 'hand' || washMode === 'prohibited') return { kind: washMode }
  const missing = []
  if (washMode === null) missing.push('режим стирки')
  if (maxTemperature === null) missing.push('максимальная температура')
  if (missing.length) return { kind: 'unknown', missing }
  return { kind: 'machine', colorGroup: item.colorGroup, mode: washMode, maxTemperature }
}

function isMachineMode(mode) {
  return mode === 'normal' || mode === 'delicate'
}

export function isSavedPlan(plan) {
  if (!plan || plan.schemaVersion !== 1 || !Array.isArray(plan.batches) || !Array.isArray(plan.knownItemIds)) return false
  const isId = (id) => typeof id === 'string' && id.trim().length > 0
  const batchIds = new Set()
  for (const batch of plan.batches) {
    if (!batch || !isId(batch.id) || batchIds.has(batch.id)
      || !COLOR_GROUPS.some((group) => group.value === batch.colorGroup)
      || !isMachineMode(batch.mode)
      || !Array.isArray(batch.itemIds) || !batch.itemIds.every(isId)) return false
    batchIds.add(batch.id)
  }
  return plan.knownItemIds.every(isId)
}

export function makePlan(items) {
  const byGroup = new Map()
  for (const item of items) {
    const info = classifyItem(item)
    if (info.kind !== 'machine') continue
    const id = `${info.colorGroup}:${info.mode}`
    if (!byGroup.has(id)) byGroup.set(id, { id, colorGroup: info.colorGroup, mode: info.mode, itemIds: [] })
    byGroup.get(id).itemIds.push(item.id)
  }
  return { schemaVersion: 1, batches: [...byGroup.values()], knownItemIds: items.map((item) => item.id) }
}

export function reconcilePlan(plan, items) {
  if (!plan) return null
  const itemInfo = new Map(items.map((item) => [item.id, classifyItem(item)]))
  const assigned = new Set()
  const batches = []
  for (const batch of plan.batches) {
    const itemIds = batch.itemIds.filter((id) => {
      const info = itemInfo.get(id)
      if (assigned.has(id) || info?.kind !== 'machine' || info.colorGroup !== batch.colorGroup || info.mode !== batch.mode) return false
      assigned.add(id)
      return true
    })
    if (itemIds.length) batches.push(itemIds.length === batch.itemIds.length ? batch : { ...batch, itemIds })
  }
  const knownItemIds = [...new Set(plan.knownItemIds.filter((id) => itemInfo.has(id)))]
  if (batches.length === plan.batches.length && batches.every((batch, index) => batch === plan.batches[index])
    && knownItemIds.length === plan.knownItemIds.length) return plan
  return { ...plan, batches, knownItemIds }
}

export function describePlan(plan, items) {
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const known = new Set(plan.knownItemIds)
  const assigned = new Set(plan.batches.flatMap((batch) => batch.itemIds))
  const groups = { hand: [], prohibited: [], unknown: [], pending: [] }
  for (const item of items) {
    if (assigned.has(item.id)) continue
    const info = classifyItem(item)
    const entry = { item, info, isNew: !known.has(item.id) }
    groups[info.kind === 'machine' ? 'pending' : info.kind].push(entry)
  }

  const batches = plan.batches.map((batch) => {
    const batchItems = batch.itemIds.map((id) => itemsById.get(id))
    return { ...batch, items: batchItems, temperature: batchItems.reduce((minimum, item) => Math.min(minimum, readCare(item).maxTemperature), Infinity) }
  })
  return { batches, ...groups }
}

export const SEPARATE_BATCH = 'separate'

export function moveItem(plan, item, destination, newBatchId) {
  const info = item && classifyItem(item)
  if (!plan || info?.kind !== 'machine') return { error: 'Для машинной партии нужны известные температура и машинный режим.' }

  const source = plan.batches.find((batch) => batch.itemIds.includes(item.id))
  const target = plan.batches.find((batch) => batch.id === destination)
  if (destination === SEPARATE_BATCH && source?.itemIds.length === 1) return { error: 'Вещь уже в отдельной партии.' }
  if (destination !== SEPARATE_BATCH && !target) return { error: 'Выберите существующую партию.' }
  if (target?.id === source?.id && target) return { error: 'Вещь уже находится в этой партии.' }

  if (target) {
    const reasons = []
    if (target.colorGroup !== info.colorGroup) reasons.push('разные цветовые группы')
    if (target.mode !== info.mode) reasons.push('разные режимы стирки')
    if (reasons.length) return { error: `Перенос невозможен: ${reasons.join(' и ')}.` }
  }

  const batches = plan.batches.map((batch) => {
    if (batch === source) return { ...batch, itemIds: batch.itemIds.filter((id) => id !== item.id) }
    if (batch === target) return { ...batch, itemIds: [...batch.itemIds, item.id] }
    return batch
  }).filter((batch) => batch.itemIds.length)

  if (destination === SEPARATE_BATCH) {
    batches.push({ id: newBatchId, colorGroup: info.colorGroup, mode: info.mode, itemIds: [item.id] })
  }

  return { plan: { ...plan, batches, knownItemIds: [...new Set([...plan.knownItemIds, item.id])] } }
}
