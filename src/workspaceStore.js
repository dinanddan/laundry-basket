import { getBasketItems } from './catalogModel.js'
import { loadWashPlan, saveWashPlan } from './planStorage.js'
import { demoData, isValidData, loadSavedData, writeCurrentData } from './storage.js'
import { isSavedPlan, reconcilePlan } from './washPlan.js'

export class WorkspaceConflict extends Error {
  constructor() {
    super('Данные изменились в другой вкладке. Загрузите актуальное состояние перед повторной попыткой.')
  }
}

function validatedWorkspace(state) {
  if (!state || !isValidData(state.data) || (state.plan !== null && !isSavedPlan(state.plan))) {
    throw new Error('Сохранённые данные повреждены. Исходная запись оставлена без изменений.')
  }
  const data = { ...state.data, history: state.data.history ?? [] }
  return { data, plan: reconcilePlan(state.plan, getBasketItems(data)) }
}

export function createLocalStore() {
  const cannotRead = 'Локальные данные недоступны. Исходное сохранение оставлено без изменений.'

  async function load() {
    const { data, storageState } = loadSavedData()
    const { plan, planStorageState } = loadWashPlan()
    if (storageState !== 'available' || planStorageState !== 'available') throw new Error(cannotRead)
    return { model: validatedWorkspace({ data, plan }) }
  }

  return {
    load,
    async save(snapshot, model) {
      const current = await load()
      if (JSON.stringify(current.model) !== JSON.stringify(snapshot.model)) throw new WorkspaceConflict()
      if (snapshot.model.data !== model.data) writeCurrentData(model.data, snapshot.model.data)
      if (model.plan && snapshot.model.plan !== model.plan) {
        try {
          saveWashPlan(model.plan)
        } catch {
          return { model: { ...model, plan: current.model.plan
            ? reconcilePlan(current.model.plan, getBasketItems(model.data))
            : null }, notice: 'Не удалось сохранить план в браузере. Загружен последний доступный план.' }
        }
      }
      return { model }
    },
  }
}

export function createCloudStore(client, userId) {
  function rows() {
    return client.from('laundry_workspaces')
  }

  return {
    async load() {
      const { data, error } = await rows().select('revision,state').eq('owner_id', userId).maybeSingle()
      if (error) throw new Error('Не удалось загрузить данные аккаунта. Попробуйте ещё раз.')
      if (!data) return { revision: 0, model: { data: demoData(), plan: null } }
      return { revision: data.revision, model: validatedWorkspace(data.state) }
    },
    async save(snapshot, model) {
      const revision = snapshot.revision + 1
      const update = { revision, state: model }
      const request = snapshot.revision === 0
        ? rows().insert({ ...update, owner_id: userId })
        : rows().update(update).eq('owner_id', userId).eq('revision', snapshot.revision)
      const { data, error } = await request.select('revision').maybeSingle()
      if (error?.code === '23505' || (!error && !data)) throw new WorkspaceConflict()
      if (error) throw new Error('Сервер не подтвердил сохранение. Загрузите данные перед повтором.')
      return { revision: data.revision, model }
    },
  }
}
