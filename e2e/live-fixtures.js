import { createClient } from '@supabase/supabase-js'
import { createCloudStore } from '../src/workspaceStore.js'

const empty = () => ({ data: { schemaVersion: 1, items: [], basketItemIds: [], history: [] }, plan: null })

export async function useTestWorkspaces(accounts, use) {
  const clients = []
  const snapshots = []
  const ids = new Set()

  try {
    for (const account of accounts) {
      const client = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
      const { data, error } = await client.auth.signInWithPassword(account)
      if (error || !data.user?.id || ids.has(data.user.id)) {
        throw new Error('Для живой проверки нужны два разных выделенных тестовых аккаунта.')
      }
      ids.add(data.user.id)
      const id = data.user.id
      const store = createCloudStore(client, id)
      clients.push({ client, id, store })
      snapshots.push(await store.load())
    }
    for (let index = 0; index < clients.length; index += 1) {
      await clients[index].store.save(snapshots[index], empty())
    }
    await use(clients)
  } finally {
    for (let index = 0; index < snapshots.length; index += 1) {
      const { store } = clients[index]
      const latest = await store.load()
      if (latest.revision !== snapshots[index].revision) {
        await store.save(latest, snapshots[index].model)
      }
    }
    for (const { client } of clients) await client.auth.signOut({ scope: 'local' })
  }
}
