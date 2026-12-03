import { readCare } from './care.js'
import { reconcilePlan } from './washPlan.js'

export function getBasketItems(data) {
  const byId = new Map(data.items.map((item) => [item.id, item]))
  return data.basketItemIds.map((id) => byId.get(id))
}

export function withCatalogData(model, data) {
  if (data === model.data) return model
  return { data, plan: reconcilePlan(model.plan, getBasketItems(data)) }
}

export function deleteCatalogItem(model, itemId) {
  const { data } = model
  if (!data.items.some((item) => item.id === itemId)) return model

  return withCatalogData(model, {
    ...data,
    items: data.items.filter((item) => item.id !== itemId),
    basketItemIds: data.basketItemIds.filter((id) => id !== itemId),
  })
}

export function editCatalogItem(model, itemId, values) {
  const name = values.name.trim()
  if (!name) return model

  const original = model.data.items.find(({ id }) => id === itemId)
  if (!original) return model

  const previousCare = readCare(original)
  const nextCare = readCare(values)
  const careChanged = previousCare.maxTemperature !== nextCare.maxTemperature || previousCare.washMode !== nextCare.washMode
  if (name === original.name && !careChanged) return model

  const edited = { ...original, name, ...(careChanged ? nextCare : {}) }
  return withCatalogData(model, {
    ...model.data,
    items: model.data.items.map((item) => item.id === itemId ? edited : item),
  })
}
