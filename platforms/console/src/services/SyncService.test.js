import { describe, it, expect, beforeEach, vi } from 'vitest'
import Dexie from 'dexie'
import axios from 'axios'
import { db, resetDatabase, openDatabaseFor, importLegacyDatabase, removeSentDatabases } from '../db'
import { SyncService } from './SyncService'
import { SyncRepository } from '../repositories/SyncRepository'
import { VesselRepository } from '../repositories/VesselRepository'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { BatchCostService } from './BatchCostService'
import { syncError, pendingCount, issueCount } from '../composables/useSync'

vi.mock('axios')

const signIn = (orgId, userId) => {
  localStorage.setItem('token', `token-${orgId}`)
  localStorage.setItem('orgId', orgId)
  localStorage.setItem('userId', userId)
  openDatabaseFor(orgId, userId)
}
const respond = (extra = {}) => ({ data: { results: [], updates: {}, hasMore: false, cursor: 1, inventory_snapshot: [], serverTimestamp: 't', ...extra } })
/** A server that accepts everything. */
const accept = (body) => respond({
  results: Object.entries(body.changes || {}).flatMap(([table, rows]) =>
    rows.map(row => ({ table, id: row.id, status: 'applied', version: row.version })))
})
const newVessel = () => VesselRepository.create({ name: 'FV-1', type: 'FERMENTER' })

describe('SyncService', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    localStorage.clear()
    signIn('org', 'user')
    await resetDatabase()
    axios.post.mockImplementation(async (_url, body) => accept(body))
  })

  it('marks accepted records synced and remembers its position', async () => {
    const vessel = await newVessel()
    await SyncService.sync()
    expect(await db.vessels.get(vessel.id)).toMatchObject({ sync_status: 'synced', base_version: 1 })
    expect((await db.sync_meta.get('cursor')).value).toBe(1)
    await SyncService.sync()
    expect(axios.post.mock.calls[1][1]).toMatchObject({ cursor: 1, changes: undefined })
  })

  it('keeps an edit made while the request was in flight', async () => {
    const vessel = await newVessel()
    axios.post.mockImplementationOnce(async (_url, body) => {
      await VesselRepository.update(vessel.id, { name: 'Renamed' })
      return respond({ ...accept(body).data, updates: { vessels: [{ ...vessel, name: 'FV-1' }] } })
    })
    await SyncService.sync()
    expect(await db.vessels.get(vessel.id)).toMatchObject({ name: 'Renamed', sync_status: 'pending', base_version: 1, version: 2 })
    await SyncService.sync()
    expect(axios.post.mock.calls[1][1].changes.vessels[0]).toMatchObject({ name: 'Renamed', base_version: 1 })
    expect((await db.vessels.get(vessel.id)).sync_status).toBe('synced')
  })

  it('includes changes made while a sync is already running', async () => {
    let release
    axios.post.mockImplementationOnce((_url, body) => new Promise((resolve) => { release = () => resolve(accept(body)) }))
    const first = SyncService.sync()
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    const vessel = await newVessel()
    const second = SyncService.sync()
    release()
    await Promise.all([first, second])
    expect((await db.vessels.get(vessel.id)).sync_status).toBe('synced')
  })

  it('does not undo a setting changed while the request was in flight', async () => {
    axios.post.mockImplementationOnce(async () => {
      localStorage.setItem('hiddenPages', '["/count"]')
      return respond({ orgStatus: { maxLocations: 7 } })
    })
    await SyncService.sync()
    expect(localStorage.getItem('hiddenPages')).toBe('["/count"]')
    expect(localStorage.getItem('maxLocations')).toBe('7')
  })

  it('leaves everything unsent when the network fails', async () => {
    const vessel = await newVessel()
    axios.post.mockRejectedValueOnce(new Error('Network Error'))
    await SyncService.sync()
    expect((await db.vessels.get(vessel.id)).sync_status).toBe('pending')
    expect(syncError.value).toBe('Network Error')
    expect(pendingCount.value).toBe(1)
  })

  describe('when the server refuses an edit', () => {
    let vessel
    const conflict = (body) => respond({
      results: [{ table: 'vessels', id: vessel.id, status: 'conflict', reason: 'Changed first', server: { ...vessel, name: 'Theirs', version: 5 } }]
    })
    beforeEach(async () => {
      vessel = await newVessel()
      await SyncService.sync()
      await VesselRepository.update(vessel.id, { name: 'Mine' })
      axios.post.mockImplementationOnce(async (_url, body) => conflict(body))
      await SyncService.sync()
    })

    it('shows the server copy and keeps mine for a decision', async () => {
      expect(await db.vessels.get(vessel.id)).toMatchObject({ name: 'Theirs', sync_status: 'synced', base_version: 5 })
      expect(issueCount.value).toBe(1)
      expect((await SyncRepository.getIssues())[0]).toMatchObject({ reason: 'Changed first', record: { name: 'Mine' } })
    })

    it('sends mine on top of the server copy when I choose it', async () => {
      await SyncRepository.retryIssue(`vessels:${vessel.id}`)
      await SyncService.sync()
      expect(axios.post.mock.lastCall[1].changes.vessels[0]).toMatchObject({ name: 'Mine', base_version: 5, version: 6 })
      expect(issueCount.value).toBe(0)
    })

    it('forgets mine when I keep the server copy', async () => {
      await SyncRepository.discardIssue(`vessels:${vessel.id}`)
      expect((await db.vessels.get(vessel.id)).name).toBe('Theirs')
      expect(await SyncRepository.getIssues()).toEqual([])
    })
  })

  it('stops resending a new record the server rejects, and removes it on discard', async () => {
    const vessel = await newVessel()
    axios.post.mockResolvedValueOnce(respond({ results: [{ table: 'vessels', id: vessel.id, status: 'rejected', reason: 'No' }] }))
    await SyncService.sync()
    await SyncService.sync()
    expect(axios.post.mock.lastCall[1].changes).toBeUndefined()
    await SyncRepository.discardIssue(`vessels:${vessel.id}`)
    expect(await db.vessels.get(vessel.id)).toBeUndefined()
  })

  it('reads every page', async () => {
    axios.post
      .mockResolvedValueOnce(respond({ hasMore: true, cursor: 1, inventory_snapshot: null, updates: { items: [{ id: 'a', version: 1 }] } }))
      .mockResolvedValueOnce(respond({ cursor: 2, updates: { items: [{ id: 'b', version: 1 }] } }))
    await SyncService.sync()
    expect(await db.items.count()).toBe(2)
    expect((await db.sync_meta.get('cursor')).value).toBe(2)
  })

  it('adds unsent stock movements to the server totals', async () => {
    axios.post.mockImplementationOnce(async () => {
      await LedgerRepository.addEntry({ type: 'CONSUME', item_id: 'i', location_id: 'l', quantity: -3 })
      return respond({ inventory_snapshot: [{ item_id: 'i', location_id: 'l', quantity: 10 }] })
    })
    await SyncService.sync()
    expect(await LedgerRepository.getOnhand('i', 'l')).toBe(7)
  })

  it('never sends one account\'s unsent work from another account', async () => {
    await newVessel()
    signIn('other', 'user')
    await resetDatabase()
    await SyncService.sync()
    expect(axios.post.mock.lastCall[1].changes).toBeUndefined()
    signIn('org', 'user')
    expect(await SyncRepository.countPending()).toBe(1)
  })

  it('does not treat viewing a batch as an edit', async () => {
    await db.batches.add({ id: 'b', name: 'B', org_id: 'org', version: 1, sync_status: 'synced' })
    await BatchCostService.computeAndStore('b')
    await db.batches.update('b', { sync_status: 'synced' })
    await BatchCostService.computeAndStore('b')
    expect(await db.batches.get('b')).toMatchObject({ sync_status: 'synced', version: 2 })
  })

  it('brings over the previous version\'s data, one brewery at a time', async () => {
    const legacy = new Dexie('BrewsterConsoleDB')
    legacy.version(15).stores({ vessels: 'id, org_id, sync_status', items: 'id, org_id, sync_status' })
    await legacy.vessels.bulkAdd([
      { id: '1', org_id: 'org', sync_status: 'pending', version: 3 },
      { id: '2', org_id: 'org', sync_status: 'synced', version: 2 },
      { id: '3', org_id: 'other', sync_status: 'pending', version: 1 }
    ])
    legacy.close()

    await importLegacyDatabase('org')
    expect(await db.vessels.get('1')).toMatchObject({ sync_status: 'pending', version: 3 })
    expect(await db.vessels.get('2')).toMatchObject({ base_version: 2 })
    expect(await db.vessels.get('3')).toBeUndefined()
    expect(await Dexie.exists('BrewsterConsoleDB')).toBe(true)

    signIn('other', 'user')
    await resetDatabase()
    await importLegacyDatabase('other')
    expect(await db.vessels.count()).toBe(1)
    expect(await Dexie.exists('BrewsterConsoleDB')).toBe(false)
  })
})

it('clears other breweries from the device at sign-out unless they have unsent changes', async () => {
  for (const org of ['sent', 'unsent', 'open']) {
    signIn(org, 'user')
    await resetDatabase()
    if (org === 'unsent') await newVessel()
  }
  await removeSentDatabases(['sent', 'unsent', 'open'], 'user')
  const names = await Dexie.getDatabaseNames()
  expect(names).not.toContain('brewledger-sent-user')
  expect(names).toEqual(expect.arrayContaining(['brewledger-unsent-user', 'brewledger-open-user']))
})

describe('after another tab changes account', () => {
  it("does not send this tab's changes as the other brewery's", async () => {
    localStorage.clear()
    signIn('org', 'user')
    await resetDatabase()
    axios.post.mockReset()
    await newVessel()
    localStorage.setItem('orgId', 'other-org')
    localStorage.setItem('token', 'token-other-org')
    await SyncService.sync()
    expect(axios.post).not.toHaveBeenCalled()
    expect(await db.vessels.where('sync_status').equals('pending').count()).toBe(1)
  })
})
