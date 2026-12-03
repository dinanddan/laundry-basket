import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const ownerA = '00000000-0000-4000-8000-000000000001'
const ownerB = '00000000-0000-4000-8000-000000000002'
const state = JSON.stringify({ data: { schemaVersion: 1, items: [], basketItemIds: [], history: [] }, plan: null })
const insert = 'insert into public.laundry_workspaces (owner_id, revision, state) values ($1, 1, $2)'

test('migration grants authenticated owners read/write access and isolates two owners', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable
        as 'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      grant usage on schema auth to authenticated;
    `)
    await db.query('insert into auth.users (id) values ($1), ($2)', [ownerA, ownerB])
    await db.exec(await readFile(new URL('../supabase/migrations/202612030001_laundry_workspaces.sql', import.meta.url), 'utf8'))

    async function asRole(role, ownerId, operation) {
      await db.exec(role === 'authenticated' ? 'set role authenticated' : 'set role anon')
      try {
        await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ownerId])
        return await operation()
      } finally {
        await db.exec('reset role')
      }
    }

    await asRole('authenticated', ownerA, async () => {
      await db.query(insert, [ownerA, state])
      await assert.rejects(db.query(insert, [ownerB, state]), { code: '42501' })
      assert.deepEqual((await db.query('select owner_id from public.laundry_workspaces')).rows, [{ owner_id: ownerA }])
    })
    await asRole('authenticated', ownerB, async () => {
      await db.query(insert, [ownerB, state])
      assert.deepEqual((await db.query('select owner_id from public.laundry_workspaces')).rows, [{ owner_id: ownerB }])
      const foreign = await db.query('update public.laundry_workspaces set revision = 2 where owner_id = $1 returning revision', [ownerA])
      assert.deepEqual(foreign.rows, [])
      const own = await db.query('update public.laundry_workspaces set revision = 2 where owner_id = $1 and revision = 1 returning revision', [ownerB])
      assert.deepEqual(own.rows, [{ revision: 2 }])
      const stale = await db.query('update public.laundry_workspaces set revision = 2 where owner_id = $1 and revision = 1 returning revision', [ownerB])
      assert.deepEqual(stale.rows, [])
      await assert.rejects(db.query('update public.laundry_workspaces set owner_id = $1 where owner_id = $2', [ownerA, ownerB]), { code: '42501' })
      await assert.rejects(db.exec('delete from public.laundry_workspaces'), { code: '42501' })
    })
    await asRole('anon', '', () => assert.rejects(db.exec('select * from public.laundry_workspaces'), { code: '42501' }))
  } finally {
    await db.close()
  }
})
