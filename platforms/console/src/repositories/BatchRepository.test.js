import { describe, it, expect, beforeEach } from 'vitest'
import { db, resetDatabase } from '../db'
import { BatchRepository } from './BatchRepository'
import { BatchLocationRepository } from './BatchLocationRepository'

describe('BatchRepository.delete', () => {
  let batch
  beforeEach(async () => {
    localStorage.clear()
    localStorage.setItem('token', 't')
    localStorage.setItem('orgId', 'org')
    await resetDatabase()
    batch = await BatchRepository.create({
      name: 'Pale', total_theoretical_volume: 10, splits: [{ vessel_id: 'fv1', current_volume: 10 }]
    })
    await db.ledger_entries.add({ id: 'l1', type: 'CONSUME', batch_id: batch.id, item_id: 'i', location_id: 'x', quantity: -5, org_id: 'org' })
  })

  it('hides the batch, frees its vessel and queues both for sync', async () => {
    await BatchRepository.delete(batch.id)
    expect(await BatchRepository.getAll()).toEqual([])
    expect(await BatchRepository.getById(batch.id)).toBeNull()
    expect(await BatchLocationRepository.getByBatchId(batch.id)).toEqual([])
    expect(await db.batches.get(batch.id)).toMatchObject({ sync_status: 'pending', version: 2 })
    const [split] = await db.batch_locations.toArray()
    expect(split).toMatchObject({ sync_status: 'pending', version: 2 })
    expect(split.deleted_at).toBeTruthy()
  })

  it('keeps ledger history', async () => {
    await BatchRepository.delete(batch.id)
    expect(await db.ledger_entries.get('l1')).toBeTruthy()
  })

  it('ignores a late edit to a deleted batch', async () => {
    await BatchRepository.delete(batch.id)
    expect(await BatchRepository.update(batch.id, { name: 'Zombie' })).toBeNull()
    expect(await db.batches.get(batch.id)).toMatchObject({ name: 'Pale', version: 2 })
  })
})
