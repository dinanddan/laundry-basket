import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteCatalogItem, getBasketItems, withCatalogData } from '../src/catalogModel.js'
import { palette } from '../src/palette.js'
import { loadWashPlan, saveWashPlan } from '../src/planStorage.js'
import { loadSavedData, saveData } from '../src/storage.js'
import { describePlan, makePlan, moveItem, SEPARATE_BATCH } from '../src/washPlan.js'

function item(id, overrides = {}) {
  return { id, name: id, type: 'shirt', colorGroup: 'light', maxTemperature: 40, washMode: 'normal', ...overrides }
}

function fixture(items, basketItemIds = items.map(({ id }) => id)) {
  const data = { schemaVersion: 1, items, basketItemIds }
  return { data, plan: makePlan(getBasketItems(data)) }
}

function view(model) {
  return describePlan(model.plan, getBasketItems(model.data))
}

test('deletes only the specified ID when names match and leaves the other row intact', () => {
  const first = item('one', { name: 'Duplicate' })
  const second = item('two', { name: 'Duplicate' })
  const model = fixture([first, second], ['two'])
  const result = deleteCatalogItem(model, 'one')

  assert.deepEqual(result.data.items, [second])
  assert.deepEqual(result.data.basketItemIds, ['two'])
  assert.equal(result.plan, model.plan)
  assert.deepEqual(model.data.items, [first, second])
  assert.equal(deleteCatalogItem(result, 'missing'), result)
})

test('deletes a basket item and recalculates the minimum from 30 to 40', () => {
  const model = fixture([item('40'), item('30', { maxTemperature: 30 })])
  assert.equal(view(model).batches[0].temperature, 30)

  const result = deleteCatalogItem(model, '30')
  assert.deepEqual(result.data.basketItemIds, ['40'])
  assert.deepEqual(result.plan.knownItemIds, ['40'])
  assert.deepEqual(view(result).batches.map(({ temperature, itemIds }) => [temperature, itemIds]), [[40, ['40']]])
})

test('deleting the sole piece of a batch preserves other manual assignments', () => {
  const first = item('first')
  const moved = item('moved', { maxTemperature: 30 })
  const dark = item('dark', { colorGroup: 'dark' })
  const model = fixture([first, moved, dark])
  assert.match(moveItem(model.plan, moved, 'dark:normal', 'unused').error, /разные цветовые группы/)
  const { plan } = moveItem(model.plan, moved, SEPARATE_BATCH, 'manual-batch')
  const manual = { ...model, plan }
  const result = deleteCatalogItem(manual, 'dark')

  assert.deepEqual(result.plan.batches.map(({ id, itemIds }) => [id, itemIds]), [
    ['light:normal', ['first']], ['manual-batch', ['moved']],
  ])
  assert.deepEqual(view(result).batches.map(({ temperature }) => temperature), [40, 30])
})

test('removes delicate, hand, prohibited, unknown and pending items and their plan references', () => {
  const ready = item('ready')
  const special = [
    item('delicate', { washMode: 'delicate' }),
    item('hand', { washMode: 'hand', maxTemperature: null }),
    item('prohibited', { washMode: 'prohibited', maxTemperature: null }),
    item('unknown', { washMode: null, maxTemperature: null }),
  ]
  const pending = item('pending')
  let model = fixture([ready, ...special, pending], [ready.id, ...special.map(({ id }) => id)])
  model = withCatalogData(model, { ...model.data, basketItemIds: [...model.data.basketItemIds, pending.id] })

  assert.deepEqual(['hand', 'prohibited', 'unknown', 'pending'].map((kind) => view(model)[kind][0].item.id),
    ['hand', 'prohibited', 'unknown', 'pending'])
  for (const { id } of [...special, pending]) {
    model = deleteCatalogItem(model, id)
    assert.equal(model.data.basketItemIds.includes(id), false)
    assert.equal(model.plan.knownItemIds.includes(id), false)
    assert.equal(model.plan.batches.some((batch) => batch.itemIds.includes(id)), false)
    assert.equal(['hand', 'prohibited', 'unknown', 'pending'].some((kind) => view(model)[kind].some(({ item }) => item.id === id)), false)
  }
  assert.deepEqual(model.plan.batches.map(({ itemIds }) => itemIds), [[ready.id]])
})

test('empty catalog persists and a stale separately saved plan reconciles after loading', (context) => {
  const originalWindow = globalThis.window
  const storage = new Map()
  globalThis.window = { localStorage: {
    getItem(key) { return storage.get(key) ?? null },
    setItem(key, value) { storage.set(key, value) },
  } }
  context.after(() => {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  })

  const model = fixture([item('last')])
  saveWashPlan(model.plan)
  const result = deleteCatalogItem(model, 'last')
  saveData(result.data)

  const restoredData = loadSavedData()
  assert.deepEqual(restoredData, { data: { schemaVersion: 1, items: [], basketItemIds: [], history: [] }, storageState: 'available' })
  const stalePlan = loadWashPlan()
  assert.equal(stalePlan.plan.batches[0].itemIds[0], 'last')
  const reconciled = withCatalogData({ data: model.data, plan: stalePlan.plan }, restoredData.data)
  assert.deepEqual(reconciled.plan, { schemaVersion: 1, batches: [], knownItemIds: [] })
})

function luminance(hex) {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  return channels
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
}

test('main palette supports readable text and visible control borders and focus', () => {
  const pairs = [
    ['text', 'surface', 4.5], ['secondary', 'background', 4.5], ['secondary', 'subtle', 4.5],
    ['surface', 'primary', 4.5], ['surface', 'primary-hover', 4.5], ['surface', 'error', 4.5],
    ['ink', 'soft', 4.5], ['success', 'success-soft', 4.5], ['info', 'info-soft', 4.5],
    ['warning', 'warning-soft', 4.5], ['error', 'danger-soft', 4.5],
    ['control-border', 'surface', 3], ['control-border', 'background', 3],
    ['primary', 'surface', 3], ['primary', 'background', 3],
  ]
  for (const [first, second, minimum] of pairs) {
    const [a, b] = [palette[first], palette[second]].map(luminance)
    const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    assert.ok(contrast >= minimum, `${first} / ${second}: ${contrast.toFixed(2)} < ${minimum}`)
  }
})
