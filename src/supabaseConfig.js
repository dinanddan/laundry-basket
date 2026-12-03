export function publicSupabaseConfig(endpoint, publishableKey) {
  const rawUrl = endpoint?.trim()
  const key = publishableKey?.trim()
  if (!rawUrl && !key) return null

  try {
    const url = new URL(rawUrl ?? '')
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
      && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '')) {
      return { endpoint: url.origin, publishableKey: key }
    }
  } catch {
    // Configuration errors must never include environment values.
  }
  throw new Error('Для Supabase нужны HTTPS-адрес проекта и публичный ключ формата sb_publishable_.')
}
