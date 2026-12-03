import assert from 'node:assert/strict'
import test from 'node:test'
import { editCatalogItem, getBasketItems } from '../src/catalogModel.js'
import { confirmWashCollection, isWashHistory, reviewWashCollection } from '../src/washHistory.js'
import { describePlan, makePlan, moveItem, SEPARATE_BATCH } from '../src/washPlan.js'

const oldWash = {
  id: 'old-wash',
  completedAt: '2026-11-19T10:20:00.000Z',
  colorGroup: 'light',
  mode: 'normal',
  temperature: 30,
  items: [{ id: 'tshirt', name: 'Футболка' }, { id: 'shirt', name: 'Рубашка' }],
}

const shirt = { id: 'shirt', name: 'Рубашка', type: 'shirt', colorGroup: 'light', washMode: 'normal', maxTemperature: 40 }
const tshirt = { ...shirt, id: 'tshirt', name: 'Футболка', type: 't-shirt', washMode: 'hand', maxTemperature: null }

function workspace(items = [tshirt, shirt], basketItemIds = [], plan = null) {
  return { data: { schemaVersion: 1, items, basketItemIds, history: [oldWash] }, plan }
}

test('old 30°C wash previews a separate hand-wash item and a 40°C machine batch', () => {
  const model = workspace()
  const review = reviewWashCollection(model, oldWash.id)
  assert.equal(isWashHistory([oldWash]), true)
  assert.equal(review.entry.temperature, 30)
  assert.deepEqual(Object.keys(review.entry.items[0]), ['id', 'name'])
  assert.deepEqual(review.items.map(({ care, status }) => [care.kind, status]), [['hand', 'add'], ['machine', 'add']])
  assert.deepEqual(review.batches.map(({ temperature, items }) => [temperature, items.map(({ id }) => id)]), [[40, ['shirt']]])

  const outcome = confirmWashCollection(model, review)
  assert.equal(outcome.kind, 'ready')
  const after = describePlan(outcome.model.plan, getBasketItems(outcome.model.data))
  assert.deepEqual(after.batches.map(({ temperature, itemIds }) => [temperature, itemIds]), [[40, ['shirt']]])
  assert.deepEqual(after.hand.map(({ item }) => item.id), ['tshirt'])
  assert.deepEqual(outcome.model.data.basketItemIds, ['tshirt', 'shirt'])
  assert.equal(outcome.model.data.history[0].temperature, 30)
})

test('opening then cancelling the review leaves catalog, basket, history and plan unchanged', () => {
  const model = workspace([tshirt, shirt], ['shirt'], makePlan([shirt]))
  const before = structuredClone(model)
  assert.ok(reviewWashCollection(model, oldWash.id))
  assert.deepEqual(model, before)
})

test('deleted and already selected items are identified and are never added twice', () => {
  const model = workspace([shirt], ['shirt'], makePlan([shirt]))
  const review = reviewWashCollection(model, oldWash.id)
  assert.deepEqual(review.items.map(({ status }) => status), ['missing', 'selected'])
  const outcome = confirmWashCollection(model, review)
  assert.equal(outcome.added, 0)
  assert.equal(outcome.missing, 1)
  assert.equal(outcome.alreadySelected, 1)
  assert.equal(outcome.model, model)
})

test('reviewing again after a second click marks existing items without adding them', () => {
  const model = workspace()
  const initial = reviewWashCollection(model, oldWash.id)
  const { model: collected } = confirmWashCollection(model, initial)
  const stale = confirmWashCollection(collected, initial)
  assert.equal(stale.kind, 'changed')
  const repeated = confirmWashCollection(collected, stale.review)
  assert.equal(repeated.added, 0)
  assert.equal(repeated.alreadySelected, 2)
  assert.equal(repeated.model, collected)
})

test('a concurrent care change requires a fresh confirmation and preserves manual assignments', () => {
  const dark = { ...shirt, id: 'dark', colorGroup: 'dark' }
  const darkOther = { ...dark, id: 'other-dark' }
  const automatic = makePlan([dark, darkOther])
  const manual = moveItem(automatic, dark, SEPARATE_BATCH, 'manual-dark').plan
  const model = workspace([tshirt, shirt, dark, darkOther], ['dark', 'other-dark'], manual)
  const initial = reviewWashCollection(model, oldWash.id)
  const edited = editCatalogItem(model, 'shirt', { ...shirt, maxTemperature: 60 })
  const outdated = confirmWashCollection(edited, initial)
  assert.equal(outdated.kind, 'changed')
  assert.equal(outdated.review.batches.find(({ fresh }) => fresh).temperature, 60)
  const updated = confirmWashCollection(edited, outdated.review)
  assert.deepEqual(updated.model.plan.batches.find(({ id }) => id === 'manual-dark'), manual.batches.find(({ id }) => id === 'manual-dark'))
  assert.deepEqual(edited.data.basketItemIds, ['dark', 'other-dark'])
})
