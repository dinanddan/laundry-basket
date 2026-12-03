import { isSavedPlan } from './washPlan.js'

const PLAN_STORAGE_KEY = 'laundry-basket:wash-plan:v1'

export function loadWashPlan() {
  let raw
  try {
    raw = window.localStorage.getItem(PLAN_STORAGE_KEY)
  } catch {
    return { plan: null, planStorageState: 'unavailable' }
  }
  if (raw === null) return { plan: null, planStorageState: 'available' }

  try {
    const plan = JSON.parse(raw)
    if (isSavedPlan(plan)) return { plan, planStorageState: 'available' }
  } catch {
    // Keep an unreadable record intact.
  }
  return { plan: null, planStorageState: 'corrupted' }
}

export function saveWashPlan(plan) {
  window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan))
}
