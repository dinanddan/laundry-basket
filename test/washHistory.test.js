import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteCatalogItem, editCatalogItem, getBasketItems } from '../src/catalogModel.js'
import { STORAGE_KEY, loadSavedData, saveData, writeCurrentData, CatalogStorageConflict } from '../src/storage.js'
import { collectWashItems, commitBatchCompletion, isWashHistory, lastWashByItem, newestWashes, previewBatch } from '../src/washHistory.js'
import { describePlan, makePlan, moveItem, SEPARATE_BATCH } from '../src/washPlan.js'

const event = { id: 'finished-1', completedAt: '2026-11-19T10:20:00.000Z' }

function item(id, extra = {}) {
  return { id, name: id, type: 'shirt', colorGroup: 'light', maxTemperature: 40, washMode: 'normal', ...extra }
}

function fixture(items, basketItemIds = items.map(({ id }) => id)) {
  const data = { schemaVersion: 1, items, basketItemIds, history: [] }
  return { data, plan: makePlan(getBasketItems(data)) }
}

function moveToOwnBatch(model, moved, id) {
  return { ...model, plan: moveItem(model.plan, moved, SEPARATE_BATCH, id).plan }
}

function browserStorage(context) {
  const previous = globalThis.window
  const values = new Map()
  const writes = []
  const storage = {
    getItem(key) { return values.get(key) ?? null },
    setItem(key, value) { writes.push([key, value]); values.set(key, value) },
  }
  globalThis.window = { localStorage: storage }
  context.after(() => {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  return { values, writes, storage }
}

test('rename trims input, validates blank values, retains care, IDs and manual assignments', () => {
  const first = item('first')
  const second = item('second')
  const model = moveToOwnBatch(fixture([first, second]), second, 'manual')

  const edited = editCatalogItem(model, second.id, { ...second, name: '  Новое имя  ' })
  assert.deepEqual(edited.data.items[1], { ...second, name: 'Новое имя' })
  assert.equal(edited.data.basketItemIds, model.data.basketItemIds)
  assert.equal(edited.plan, model.plan)
  assert.equal(previewBatch(edited, 'manual').items[0].name, 'Новое имя')
  assert.equal(editCatalogItem(model, first.id, { ...first, name: '  ' }), model)

  const legacy = { id: 'legacy', name: 'Старое', type: 'shirt', colorGroup: 'light' }
  const legacyModel = fixture([legacy])
  const renamedLegacy = editCatalogItem(legacyModel, 'legacy', { name: 'Новое', maxTemperature: null, washMode: null })
  assert.deepEqual(renamedLegacy.data.items[0], { ...legacy, name: 'Новое' })
})

test('completion writes history and basket together, preserving a separate manual assignment', (context) => {
  const { writes } = browserStorage(context)
  const first = item('a')
  const second = item('b', { maxTemperature: 30 })
  const manual = item('c', { maxTemperature: 60 })
  const model = moveToOwnBatch(fixture([first, second, manual]), manual, 'manual')
  saveData(model.data)
  writes.length = 0
  const review = previewBatch(model, 'light:normal')
  const result = commitBatchCompletion(model, review, event, (data) => writeCurrentData(data, model.data))

  assert.equal(result.kind, 'completed')
  assert.deepEqual(result.model.data.basketItemIds, ['c'])
  assert.equal(result.model.data.items, model.data.items)
  assert.equal(result.model.plan.batches[0].id, 'manual')
  assert.deepEqual(result.entry, {
    ...event, colorGroup: 'light', mode: 'normal', temperature: 30,
    items: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }],
  })
  assert.equal(writes.length, 1)
  assert.equal(writes[0][0], STORAGE_KEY)
  assert.deepEqual(loadSavedData().data, result.model.data)
  assert.equal(commitBatchCompletion(result.model, review, event, () => assert.fail('duplicate write')).kind, 'duplicate')
})

test('a changed name, membership or non-limiting temperature requires another review', () => {
  const first = item('first', { maxTemperature: 30 })
  const second = item('second', { maxTemperature: 40 })
  const model = fixture([first, second])
  const review = previewBatch(model, 'light:normal')
  const noWrite = () => assert.fail('incorrectly accepted stale review')
  const changed = editCatalogItem(model, second.id, { ...second, maxTemperature: 60 })
  const result = commitBatchCompletion(changed, review, event, noWrite)
  assert.equal(result.kind, 'changed')
  assert.equal(result.preview.temperature, 30)
  assert.equal(result.preview.items[1].maxTemperature, 60)
  assert.equal(commitBatchCompletion(editCatalogItem(model, second.id, { ...second, name: 'changed' }), review, event, noWrite).kind, 'changed')
  assert.equal(commitBatchCompletion(deleteCatalogItem(model, second.id), review, event, noWrite).kind, 'changed')
  assert.equal(commitBatchCompletion(fixture([]), review, event, noWrite).kind, 'missing')
})

test('a failed storage write leaves both basket and history on their previous revision', (context) => {
  const { storage } = browserStorage(context)
  const model = fixture([item('first')])
  saveData(model.data)
  storage.setItem = () => { throw new Error('quota exceeded') }

  const result = commitBatchCompletion(model, previewBatch(model, 'light:normal'), event,
    (data) => writeCurrentData(data, model.data))
  assert.equal(result.kind, 'storage-error')
  assert.deepEqual(loadSavedData().data, model.data)
  assert.deepEqual(model.data.basketItemIds, ['first'])
  assert.deepEqual(model.data.history, [])
  assert.equal(model.plan.batches.length, 1)
})

test('newer saved catalog cannot be overwritten using an old revision', (context) => {
  browserStorage(context)
  const cached = fixture([item('first')]).data
  saveData(cached)
  const current = { ...cached, items: [item('first', { name: 'Edited in another tab' })] }
  saveData(current)
  assert.throws(() => writeCurrentData({ ...cached, basketItemIds: [] }, cached), CatalogStorageConflict)
  assert.deepEqual(loadSavedData().data, current)
})

test('history snapshots and latest date remain independent of name changes and deletion', () => {
  const first = item('first', { name: 'Одинаковое имя' })
  const second = item('second', { name: 'Одинаковое имя', maxTemperature: 30 })
  const model = fixture([first, second])
  const finished = commitBatchCompletion(model, previewBatch(model, 'light:normal'), event, () => {}).model
  const changed = deleteCatalogItem(editCatalogItem(finished, first.id, { ...first, name: 'Новое', maxTemperature: 20 }), second.id)
  const later = { ...event, id: 'newer', completedAt: '2026-11-21T10:20:00.000Z',
    colorGroup: 'light', mode: 'normal', temperature: 20, items: [{ id: 'first', name: 'Новое' }] }
  assert.equal(changed.data.history, finished.data.history)
  assert.deepEqual(changed.data.history[0].items, [{ id: 'first', name: first.name }, { id: 'second', name: second.name }])
  assert.equal(changed.data.history[0].temperature, 30)
  assert.deepEqual(newestWashes([...changed.data.history, later]).map(({ id }) => id), [later.id, event.id])
  assert.deepEqual([...lastWashByItem([...changed.data.history, later])], [
    ['first', later.completedAt], ['second', event.completedAt],
  ])
})

test('repeat collection counts missing and selected items and calculates fresh care without moving other assignments', () => {
  const first = item('first', { name: 'Текущее название', maxTemperature: 20, washMode: 'delicate' })
  const selected = item('selected')
  const other = item('other')
  const model = moveToOwnBatch(fixture([first, selected, other], [selected.id, other.id]), selected, 'manual')
  const entry = { ...event, colorGroup: 'light', mode: 'normal', temperature: 60,
    items: [{ id: first.id, name: 'Прошлое название' }, { id: selected.id, name: selected.name }, { id: 'deleted', name: 'Удалено' }] }
  const current = { ...model, data: { ...model.data, history: [entry] } }
  const { model: reassembled, ...counts } = collectWashItems(current, entry)
  const displayed = describePlan(reassembled.plan, getBasketItems(reassembled.data))

  assert.deepEqual(counts, { added: 1, alreadySelected: 1, missing: 1 })
  assert.deepEqual(reassembled.data.basketItemIds, ['selected', 'other', 'first'])
  assert.equal(reassembled.data.items, current.data.items)
  assert.equal(reassembled.data.history, current.data.history)
  assert.equal(displayed.batches.find(({ id }) => id === 'manual').items[0].id, selected.id)
  const added = displayed.batches.find(({ itemIds }) => itemIds.includes(first.id))
  assert.deepEqual([added.mode, added.temperature, added.items[0].name], ['delicate', 20, 'Текущее название'])
  assert.equal(collectWashItems(reassembled, entry).model, reassembled)
})

test('legacy records load with empty history and invalid history is never silently overwritten', (context) => {
  const { values, writes } = browserStorage(context)
  const old = { schemaVersion: 1, items: [item('first')], basketItemIds: ['first'] }
  const legacy = JSON.stringify(old)
  values.set(STORAGE_KEY, legacy)
  assert.deepEqual(loadSavedData().data, { ...old, history: [] })
  assert.equal(values.get(STORAGE_KEY), legacy)
  assert.equal(writes.length, 0)

  assert.equal(isWashHistory([]), true)
  const corrupt = JSON.stringify({ ...old, history: [{ ...event, completedAt: 'wrong' }] })
  values.set(STORAGE_KEY, corrupt)
  assert.equal(loadSavedData().storageState, 'corrupted')
  assert.equal(values.get(STORAGE_KEY), corrupt)
})
