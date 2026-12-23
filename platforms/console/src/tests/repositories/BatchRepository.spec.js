import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BatchRepository } from '../../repositories/BatchRepository';
import { BatchMilestoneRepository } from '../../repositories/BatchMilestoneRepository';
import { BatchLocationRepository } from '../../repositories/BatchLocationRepository';
import { db } from '../../db';
import { AuthService } from '../../services/AuthService';

vi.mock('../../services/AuthService', () => ({
  AuthService: {
    getSession: vi.fn()
  }
}));

describe('BatchRepository', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    
    vi.mocked(AuthService.getSession).mockResolvedValue({
      orgId: 'test-org',
      token: 'test-token'
    });
  });

  it('should create a planned batch with milestone definitions and none completed', async () => {
    const batchData = {
      name: 'Batch 1',
      brew_type: 'Ale',
      target_volume: 100
    };

    const created = await BatchRepository.create(batchData);

    expect(created.id).toBeDefined();
    expect(created.status).toBe('PLANNED');
    expect(created.org_id).toBe('test-org');

    expect(created.milestone_definitions.length).toBeGreaterThan(0);
    expect(await BatchMilestoneRepository.getByBatchId(created.id)).toEqual([]);
  });

  it('should update status', async () => {
    const batch = await BatchRepository.create({ name: 'Batch 2' });
    
    // Update to IN_PROGRESS
    const updated = await BatchRepository.updateStatus(batch.id, 'IN_PROGRESS');
    expect(updated.status).toBe('IN_PROGRESS');
  });

  it('should create batch with single vessel (legacy path)', async () => {
    const batch = await BatchRepository.create({
      name: 'Batch 3',
      vessel_id: 'vessel-1',
      planned_volume: 10
    });
    expect(batch.id).toBeDefined();
    expect(batch.total_theoretical_volume).toBe(10);
    const splits = await BatchLocationRepository.getByBatchId(batch.id);
    expect(splits.length).toBe(1);
    expect(splits[0].vessel_id).toBe('vessel-1');
    expect(splits[0].current_volume).toBe(10);
  });

  it('should soft-delete a batch and release its vessel assignments', async () => {
    const batch = await BatchRepository.create({
      name: 'Batch to delete',
      total_theoretical_volume: 10,
      splits: [{ vessel_id: 'vessel-delete', current_volume: 10 }]
    });
    const [split] = await BatchLocationRepository.getByBatchId(batch.id);

    await BatchRepository.delete(batch.id);

    const storedBatch = await db.batches.get(batch.id);
    const storedSplit = await db.batch_locations.get(split.id);
    expect(storedBatch.deleted_at).toBeDefined();
    expect(storedBatch.sync_status).toBe('pending');
    expect(storedSplit.deleted_at).toBeDefined();
    expect(storedSplit.sync_status).toBe('pending');
    expect(await BatchRepository.getById(batch.id)).toBeNull();
    expect((await BatchRepository.getAll()).some(item => item.id === batch.id)).toBe(false);
    expect(await BatchLocationRepository.getByBatchId(batch.id)).toEqual([]);
  });
});
