import { describe, it, expect, beforeEach } from 'vitest'
import { db, resetDatabase } from '../db'
import { BatchRepository } from './BatchRepository'
import { BatchLocationRepository } from './BatchLocationRepository'
import { BatchLocationTransferRepository } from './BatchLocationTransferRepository'

const create = (name, status, vesselId = 'fv1') => BatchRepository.create({
  name, status, total_theoretical_volume: 10, splits: [{ vessel_id: vesselId, current_volume: 10 }]
})

describe('vessel sharing', () => {
  beforeEach(async () => {
    localStorage.clear()
    localStorage.setItem('token', 't')
    localStorage.setItem('orgId', 'org')
    await resetDatabase()
    await db.vessels.bulkAdd([
      { id: 'fv1', name: 'FV-1', type: 'FERMENTER', org_id: 'org' },
      { id: 'fv2', name: 'FV-2', type: 'FERMENTER', org_id: 'org' }
    ])
  })

  it('lets planned batches share a vessel, even an occupied one', async () => {
    await create('Active', 'Knocked Out')
    await create('Plan 1', 'PLANNED')
    await create('Plan 2', 'PLANNED')
    expect(await db.batch_locations.where('vessel_id').equals('fv1').count()).toBe(3)
  })

  it('refuses a second started batch and leaves nothing behind', async () => {
    await create('Active', 'Knocked Out')
    await expect(create('Other', 'Knocked Out')).rejects.toThrow('FV-1 is in use by Active')
    expect((await BatchRepository.getAll()).map(b => b.name)).toEqual(['Active'])
  })

  it('blocks starting a planned batch until the vessel is free', async () => {
    const active = await create('Active', 'Knocked Out')
    const planned = await create('Next', 'PLANNED')
    await expect(BatchRepository.updateStatus(planned.id, 'Knocked Out')).rejects.toThrow('in use by Active')
    expect((await BatchRepository.getById(planned.id)).status).toBe('PLANNED')

    const [split] = await BatchLocationRepository.getByBatchId(active.id)
    await BatchLocationRepository.delete(split.id)
    expect((await BatchRepository.updateStatus(planned.id, 'Knocked Out')).status).toBe('Knocked Out')
  })

  it('ignores vessels held by deleted batches', async () => {
    const active = await create('Active', 'Knocked Out')
    const planned = await create('Next', 'PLANNED')
    await BatchRepository.delete(active.id)
    expect((await BatchRepository.updateStatus(planned.id, 'Knocked Out')).status).toBe('Knocked Out')
  })

  it('records a transfer into an empty vessel', async () => {
    const active = await create('Active', 'Knocked Out')
    const [split] = await BatchLocationRepository.getByBatchId(active.id)
    await BatchLocationTransferRepository.recordTransfer({ source_batch_location_id: split.id, destination_vessel_id: 'fv2', volume: 4 })
    const volumes = (await BatchLocationRepository.getByBatchId(active.id)).map(s => [s.vessel_id, s.current_volume]).sort()
    expect(volumes).toEqual([['fv1', 6], ['fv2', 4]])
  })
})
