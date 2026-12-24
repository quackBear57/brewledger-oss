import { describe, it, expect, beforeEach } from 'vitest'
import { db, resetDatabase, openDatabaseFor } from '../db'
import { ItemRepository } from '../repositories/ItemRepository'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { CountSessionRepository } from '../repositories/CountSessionRepository'
import { ParLevelRepository } from '../repositories/ParLevelRepository'
import { LocationRepository } from '../repositories/LocationRepository'
import { findVariances, closeCount, undoCount } from './CountService'
import { getItemsBelowPar } from './StockLevelService'

let item, location, session
const rows = async (counted) => [{ ...item, counted, currentOnhand: await LedgerRepository.getOnhand(item.id, location.id) }]

beforeEach(async () => {
  localStorage.setItem('token', 't')
  localStorage.setItem('orgId', 'org')
  localStorage.setItem('userId', 'user')
  openDatabaseFor('org', 'user')
  await resetDatabase()
  item = await ItemRepository.create({ name: 'Pale malt', category: 'Malt', unit: 'lb' })
  location = await LocationRepository.create({ name: 'Dry store' })
  await LedgerRepository.addEntry({ type: 'RECEIVE', item_id: item.id, location_id: location.id, quantity: 10.3 })
  session = await CountSessionRepository.create({ location_id: location.id })
})

describe('closing a count', () => {
  it('ignores differences that are only rounding', () => {
    expect(findVariances([{ id: 'a', currentOnhand: 0.1 + 0.2, counted: 0.3 }])).toEqual([])
  })

  it('moves stock to what was counted and records the loss', async () => {
    const counted = await rows(8)
    const variances = findVariances(counted)
    variances[0].loss_type = 'breakage'
    await closeCount(session, counted, variances)
    expect(await LedgerRepository.getOnhand(item.id, location.id)).toBeCloseTo(8)
    const [entry] = await LedgerRepository.getEntries({ count_session_id: session.id })
    expect(entry).toMatchObject({ type: 'CONSUME', removal_purpose: 'loss_theft', quantity: -2.3 })
    expect(await db.variance_events.toArray()).toMatchObject([{ variance_type: 'shortage', loss_type: 'breakage', created_at: expect.any(String) }])
    expect((await CountSessionRepository.getById(session.id)).status).toBe('CLOSED')
  })

  it('cannot be saved twice', async () => {
    const counted = await rows(8)
    await closeCount(session, counted, findVariances(counted))
    await expect(closeCount(session, counted, findVariances(counted))).rejects.toThrow('already closed')
    expect(await LedgerRepository.getOnhand(item.id, location.id)).toBeCloseTo(8)
  })

  it('can be undone, keeping the TTB classification so reports cancel out', async () => {
    const counted = await rows(8)
    const variances = findVariances(counted)
    variances[0].loss_type = 'theft'
    await closeCount(session, counted, variances)
    expect(await undoCount(session.id)).toBe(1)
    expect(await LedgerRepository.getOnhand(item.id, location.id)).toBeCloseTo(10.3)
    const reversal = (await db.ledger_entries.toArray()).find(e => e.reversed_of_ledger_id)
    expect(reversal).toMatchObject({ removal_purpose: 'loss_theft', quantity: 2.3 })
  })
})

it('lists items below par for one location and for all of them', async () => {
  await ParLevelRepository.setParLevel(item.id, location.id, 12)
  await ParLevelRepository.setGlobalParLevel(item.id, 20)
  expect(await getItemsBelowPar()).toMatchObject([
    { scope: 'All locations', toOrder: 9.7 },
    { scope: 'Dry store', toOrder: 1.7 }
  ])
  await ParLevelRepository.setParLevel(item.id, location.id, 5)
  expect(await getItemsBelowPar()).toHaveLength(1)
})
