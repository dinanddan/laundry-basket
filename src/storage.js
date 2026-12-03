import { COLOR_GROUPS, DEMO_ITEMS, ITEM_TYPES } from './data.js'
import { isWashHistory } from './washHistory.js'

export const STORAGE_KEY = 'laundry-basket:v1'

function emptyData() {
  return { schemaVersion: 1, items: [], basketItemIds: [], history: [] }
}

export function demoData() {
  return { ...emptyData(), items: DEMO_ITEMS.map((item) => ({ ...item })) }
}

export function isValidData(data) {
  if (
    !data ||
    data.schemaVersion !== 1 ||
    !Array.isArray(data.items) ||
    !Array.isArray(data.basketItemIds) ||
    (data.history !== undefined && !isWashHistory(data.history))
  ) {
    return false
  }

  const ids = new Set()
  for (const item of data.items) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      ids.has(item.id) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      !ITEM_TYPES.some((type) => type.value === item.type) ||
      !COLOR_GROUPS.some((group) => group.value === item.colorGroup)
    ) {
      return false
    }
    ids.add(item.id)
  }

  const basketIds = new Set(data.basketItemIds)
  return (
    basketIds.size === data.basketItemIds.length &&
    data.basketItemIds.every((id) => typeof id === 'string' && ids.has(id))
  )
}

export function loadSavedData() {
  let raw
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { data: demoData(), storageState: 'unavailable' }
  }

  if (raw === null) {
    return { data: demoData(), storageState: 'available' }
  }

  try {
    const data = JSON.parse(raw)
    if (!isValidData(data)) {
      throw new Error('Invalid saved data')
    }
    // An intentionally empty saved catalog must stay empty.
    return { data: { ...data, history: data.history ?? [] }, storageState: 'available' }
  } catch {
    // Keep the original record intact: saving stays disabled for this session.
    return { data: emptyData(), storageState: 'corrupted' }
  }
}

export function saveData(data) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export class CatalogStorageConflict extends Error {
  constructor() {
    super('Каталог изменился в другой вкладке.')
    this.name = 'CatalogStorageConflict'
  }
}

export function writeCurrentData(data, expected) {
  const latest = loadSavedData()
  if (latest.storageState !== 'available') throw new Error('Каталог недоступен для записи.')
  if (JSON.stringify(latest.data) !== JSON.stringify(expected)) throw new CatalogStorageConflict()
  saveData(data)
}
