import { useEffect, useRef, useState } from 'react'

export function useWorkspace(store) {
  const current = useRef(null)
  const lifetime = useRef(null)
  const inFlight = useRef(false)
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const scope = {}
    lifetime.current = scope
    store.load().then((next) => {
      if (lifetime.current !== scope) return
      current.current = next
      setSnapshot(next)
    }).catch((failure) => {
      if (lifetime.current === scope) setError(failure.message)
    })
    return () => { lifetime.current = null }
  }, [store, reload])

  function reloadData() {
    if (inFlight.current) return
    lifetime.current = null
    current.current = null
    setSnapshot(null)
    setError(null)
    setReload((count) => count + 1)
  }

  async function transact(transform, refresh = false) {
    if (inFlight.current || !current.current) return { kind: 'busy' }

    const scope = lifetime.current
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const before = refresh ? await store.load() : current.current
      if (lifetime.current !== scope) return { kind: 'closed' }
      const result = transform(before.model)
      const after = result.model && result.model !== before.model
        ? await store.save(before, result.model)
        : before
      if (lifetime.current !== scope) return { kind: 'closed' }
      current.current = after
      setSnapshot(after)
      return result
    } catch (failure) {
      if (lifetime.current === scope) setError(failure.message)
      return { kind: 'error' }
    } finally {
      if (lifetime.current === scope) {
        inFlight.current = false
        setBusy(false)
      }
    }
  }

  return { model: snapshot?.model, notice: snapshot?.notice, busy, error, reloadData, transact }
}
