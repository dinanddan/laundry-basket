import { readCare, TEMPERATURES } from './care.js'
import { getBasketItems, withCatalogData } from './catalogModel.js'
import { COLOR_GROUPS } from './data.js'
import { makePlan } from './washPlan.js'

function isNonEmptyString(value) {
  return typeof value === 'string' && Boolean(value.trim())
}

function isIsoDate(value) {
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

export function isWashHistory(history) {
  if (!Array.isArray(history)) return false
  const recordIds = new Set()
  for (const entry of history) {
    if (!entry || !isNonEmptyString(entry.id) || recordIds.has(entry.id)
      || !isIsoDate(entry.completedAt) || !COLOR_GROUPS.some(({ value }) => value === entry.colorGroup)
      || !['normal', 'delicate'].includes(entry.mode) || !TEMPERATURES.includes(entry.temperature)
      || !Array.isArray(entry.items) || !entry.items.length) return false

    const itemIds = new Set()
    for (const item of entry.items) {
      if (!item || !isNonEmptyString(item.id) || !isNonEmptyString(item.name) || itemIds.has(item.id)) return false
      itemIds.add(item.id)
    }
    recordIds.add(entry.id)
  }
  return true
}

export function newestWashes(history) {
  return [...history].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
}

export function lastWashByItem(history) {
  const last = new Map()
  for (const entry of newestWashes(history)) {
    for (const { id } of entry.items) {
      if (!last.has(id)) last.set(id, entry.completedAt)
    }
  }
  return last
}

export function previewBatch(model, batchId) {
  const batches = model.plan?.batches ?? []
  const index = batches.findIndex(({ id }) => id === batchId)
  if (index < 0) return null

  const batch = batches[index]
  const basket = new Map(getBasketItems(model.data).map((item) => [item.id, item]))
  const items = []
  let temperature = Infinity
  for (const id of batch.itemIds) {
    const item = basket.get(id)
    if (!item) return null

    const { washMode, maxTemperature } = readCare(item)
    if (washMode !== batch.mode || item.colorGroup !== batch.colorGroup || maxTemperature === null) return null
    items.push({ id, name: item.name, maxTemperature })
    temperature = Math.min(temperature, maxTemperature)
  }
  if (!items.length) return null

  const preview = { batchId, number: index + 1, colorGroup: batch.colorGroup, mode: batch.mode, temperature, items }
  return { ...preview, signature: JSON.stringify(preview) }
}

export function prepareBatchCompletion(model, reviewed, event) {
  const history = model.data.history ?? []
  if (history.some(({ id }) => id === event.id)) return { kind: 'duplicate' }

  const latest = previewBatch(model, reviewed.batchId)
  if (!latest) return { kind: 'missing' }
  if (latest.signature !== reviewed.signature) return { kind: 'changed', preview: latest }

  const entry = {
    id: event.id,
    completedAt: event.completedAt,
    colorGroup: latest.colorGroup,
    mode: latest.mode,
    temperature: latest.temperature,
    items: latest.items.map(({ id, name }) => ({ id, name })),
  }
  const finishedIds = new Set(entry.items.map(({ id }) => id))
  const next = withCatalogData(model, {
    ...model.data,
    basketItemIds: model.data.basketItemIds.filter((id) => !finishedIds.has(id)),
    history: [entry, ...history],
  })

  return { kind: 'completed', model: next, entry }
}

export function commitBatchCompletion(model, reviewed, event, write) {
  const result = prepareBatchCompletion(model, reviewed, event)
  if (result.kind !== 'completed') return result
  try {
    write(result.model.data)
  } catch (error) {
    return { kind: 'storage-error', error }
  }
  return result
}

export function collectWashItems(model, entry) {
  const catalogIds = new Set(model.data.items.map(({ id }) => id))
  const selectedIds = new Set(model.data.basketItemIds)
  const addedIds = []
  let alreadySelected = 0
  let missing = 0
  for (const { id } of entry.items) {
    if (!catalogIds.has(id)) {
      missing += 1
    } else if (selectedIds.has(id)) {
      alreadySelected += 1
    } else {
      selectedIds.add(id)
      addedIds.push(id)
    }
  }

  let next = addedIds.length ? withCatalogData(model, {
    ...model.data,
    basketItemIds: [...model.data.basketItemIds, ...addedIds],
  }) : model
  if (addedIds.length && next.plan) {
    const addedSet = new Set(addedIds)
    const additions = makePlan(getBasketItems(next.data).filter(({ id }) => addedSet.has(id)))
    const usedBatchIds = new Set(next.plan.batches.map(({ id }) => id))
    const addedBatches = additions.batches.map((batch) => {
      const base = `history:${entry.id}:${batch.id}`
      let id = base
      let suffix = 1
      while (usedBatchIds.has(id)) id = `${base}:${suffix++}`
      usedBatchIds.add(id)
      return { ...batch, id }
    })
    next = {
      ...next,
      plan: {
        ...next.plan,
        batches: [...next.plan.batches, ...addedBatches],
        knownItemIds: [...new Set([...next.plan.knownItemIds, ...additions.knownItemIds])],
      },
    }
  }
  return { model: next, added: addedIds.length, alreadySelected, missing }
}
