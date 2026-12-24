import { expect, it, vi } from 'vitest'
import Dexie from 'dexie'
import { AuthService } from './services/AuthService'
import { importLegacyDatabase } from './db'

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
