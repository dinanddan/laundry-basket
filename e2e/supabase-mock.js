export const mockEndpoint = 'https://idz2-smoke.supabase.co'
export const mockAccounts = [
  { id: '00000000-0000-4000-8000-000000000001', email: 'account-a@example.invalid' },
  { id: '00000000-0000-4000-8000-000000000002', email: 'account-b@example.invalid' },
]

function tokenFor(id) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return [encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }), 'mock-signature'].join('.')
}

export async function mockSupabase(context, beforeRead = async () => {}) {
  const rows = new Map()
  const sessions = new Map()
  const calls = []

  await context.route(mockEndpoint + '/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const headers = request.headers()
    calls.push({ method, path: url.pathname })
    const respond = (status, data) => route.fulfill({
      status,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
        'access-control-allow-headers': headers['access-control-request-headers'] ?? '*',
      },
      ...(status === 204 ? {} : { json: data }),
    })
    if (method === 'OPTIONS') return respond(204)
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const account = mockAccounts.find(({ email }) => email === request.postDataJSON().email)
      if (!account) return respond(400, { message: 'Unknown test account' })
      const accessToken = tokenFor(account.id)
      sessions.set('Bearer ' + accessToken, account)
      return respond(200, {
        access_token: accessToken, refresh_token: 'mock-' + account.id, expires_in: 3600, token_type: 'bearer',
        user: { ...account, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} },
      })
    }
    const account = sessions.get(headers.authorization)
    if (!account) return respond(401, { message: 'Authentication required' })
    if (url.pathname === '/auth/v1/logout') return respond(204)
    if (url.pathname !== '/rest/v1/laundry_workspaces') return respond(404, { message: 'Unexpected mock endpoint' })

    const owner = url.searchParams.get('owner_id')?.slice(3)
    const single = headers.accept?.includes('vnd.pgrst.object')
    const result = (row) => respond(200, single ? row ?? null : row ? [row] : [])
    if (method === 'GET') {
      await beforeRead(account)
      return result(!owner || owner === account.id ? rows.get(account.id) : null)
    }
    if (method === 'POST') {
      const row = request.postDataJSON()
      if (row.owner_id !== account.id) return respond(403, { code: '42501', message: 'RLS test denial' })
      if (rows.has(account.id)) return respond(409, { code: '23505', message: 'Duplicate owner' })
      rows.set(account.id, row)
      return result(row)
    }
    if (method === 'PATCH') {
      const previous = rows.get(account.id)
      if (owner !== account.id || !previous || url.searchParams.get('revision') !== 'eq.' + previous.revision) return result(null)
      const row = { ...previous, ...request.postDataJSON() }
      rows.set(account.id, row)
      return result(row)
    }
    return respond(405, { message: 'Unexpected mock method' })
  })

  return { calls }
}
