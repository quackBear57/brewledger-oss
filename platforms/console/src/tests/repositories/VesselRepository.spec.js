import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VesselRepository } from '../../repositories/VesselRepository';
import { db } from '../../db';
import { AuthService } from '../../services/AuthService';

vi.mock('../../services/AuthService', () => ({
  AuthService: {
    getSession: vi.fn()
  }
}));

describe('VesselRepository', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.clearAllMocks();
    
    vi.mocked(AuthService.getSession).mockResolvedValue({
      orgId: 'test-org',
      token: 'test-token'
    });
  });

  it('should create and retrieve a vessel', async () => {
    const vessel = await VesselRepository.create({ name: 'FV-1', capacity: 100 });
    
    expect(vessel.id).toBeDefined();
    expect(vessel.name).toBe('FV-1');
    expect(vessel.capacity).toBe(100);
    
    const retrieved = await VesselRepository.getById(vessel.id);
    expect(retrieved.name).toBe('FV-1');
  });

  it('should update a vessel', async () => {
    const vessel = await VesselRepository.create({ name: 'FV-1' });
    const updated = await VesselRepository.update(vessel.id, { name: 'FV-01' });
    
    expect(updated.name).toBe('FV-01');
    expect(updated.version).toBeGreaterThan(vessel.version);
  });

  it('should soft delete a vessel', async () => {
    const vessel = await VesselRepository.create({ name: 'FV-2' });
    await VesselRepository.delete(vessel.id);
    
    const deleted = await VesselRepository.getById(vessel.id);
    expect(deleted.deleted_at).toBeDefined();
  });

  it('lists a deleted vessel only when asked', async () => {
    const vessel = await VesselRepository.create({ name: 'FV-3' });
    await VesselRepository.delete(vessel.id);
    expect(await VesselRepository.getAll()).toHaveLength(0);
    expect(await VesselRepository.getAll({ includeDeleted: true })).toHaveLength(1);
  });

  it('deletes the location that came with the vessel, unless another vessel uses it', async () => {
    await db.locations.bulkAdd(['own', 'shared'].map(id => ({ id, name: id, org_id: 'test-org' })));
    const own = await VesselRepository.create({ name: 'FV-4', location_id: 'own' });
    const one = await VesselRepository.create({ name: 'FV-5', location_id: 'shared' });
    await VesselRepository.create({ name: 'FV-6', location_id: 'shared' });
    await VesselRepository.delete(own.id);
    await VesselRepository.delete(one.id);
    expect((await db.locations.get('own')).deleted_at).toBeTruthy();
    expect((await db.locations.get('shared')).deleted_at).toBeUndefined();
  });

  it('refuses while a planned or started batch is assigned, and allows it once the batch is deleted', async () => {
    const vessel = await VesselRepository.create({ name: 'FV-7' });
    await db.batches.add({ id: 'b', name: 'Pale Ale', status: 'PLANNED', org_id: 'test-org' });
    await db.batch_locations.add({ id: 'bl', parent_batch_id: 'b', vessel_id: vessel.id, org_id: 'test-org' });
    await expect(VesselRepository.delete(vessel.id)).rejects.toThrow('assigned to Pale Ale');
    await db.batches.update('b', { deleted_at: 'now' });
    await VesselRepository.delete(vessel.id);
    expect(await VesselRepository.getAll()).toHaveLength(0);
  });

  it('refuses while the vessel holds stock', async () => {
    await db.locations.add({ id: 'loc', name: 'BT-1', org_id: 'test-org' });
    const vessel = await VesselRepository.create({ name: 'BT-1', location_id: 'loc' });
    await db.onhand_cache.add({ item_id: 'beer', location_id: 'loc', quantity: 4 });
    await expect(VesselRepository.delete(vessel.id)).rejects.toThrow('still has stock');
    expect((await db.locations.get('loc')).deleted_at).toBeUndefined();
  });
});
