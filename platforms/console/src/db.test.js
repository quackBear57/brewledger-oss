import { expect, it, vi } from 'vitest'
import Dexie from 'dexie'
import { AuthService } from './services/AuthService'
import { db, importLegacyDatabase } from './db'

it('has the device database ready once sign-in completes', async () => {
  await AuthService.setSession({ token: 't', orgId: 'ready-org', userId: 'u', orgName: 'Ready' })
  expect(await Dexie.getDatabaseNames()).toContain('brewledger-ready-org-u')
})

it('looks for data from the previous version without creating a database', async () => {
  await AuthService.setSession({ token: 't', orgId: 'probe-org', userId: 'u', orgName: 'Probe' })
  const open = vi.spyOn(indexedDB, 'open')
  await importLegacyDatabase('probe-org')
  expect(open).not.toHaveBeenCalled()
})

it('downloads everything again after gaining a table, keeping unsent changes', async () => {
  const name = 'brewledger-upgrade-org-u'
  const old = new Dexie(name)
  old.version(16).stores({ sync_meta: 'key', sync_issues: 'key, table', vessels: 'id, name, type, location_id, org_id, sync_status' })
  await old.sync_meta.bulkPut([{ key: 'cursor', value: 40 }, { key: 'device_id', value: 'd' }])
  await old.vessels.put({ id: 'v', sync_status: 'pending' })
  old.close()
  await AuthService.setSession({ token: 't', orgId: 'upgrade-org', userId: 'u', orgName: 'Upgrade' })
  expect(await db.sync_meta.get('cursor')).toBeUndefined()
  expect((await db.sync_meta.get('device_id')).value).toBe('d')
  expect((await db.vessels.get('v')).sync_status).toBe('pending')
})
