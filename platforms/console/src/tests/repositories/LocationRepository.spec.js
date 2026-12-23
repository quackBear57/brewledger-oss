import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LocationRepository } from '../../repositories/LocationRepository';
import { LedgerRepository } from '../../repositories/LedgerRepository';
import { db } from '../../db';
import { AuthService } from '../../services/AuthService';

vi.mock('../../services/AuthService', () => ({
  AuthService: {
    getSession: vi.fn()
  }
}));

vi.mock('../../repositories/LedgerRepository', () => ({
  LedgerRepository: {
    addEntry: vi.fn()
  }
}));

describe('LocationRepository', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.clearAllMocks();
    
    vi.mocked(AuthService.getSession).mockResolvedValue({
      orgId: 'test-org',
      token: 'test-token'
    });
  });

  it('should create and retrieve a location', async () => {

    const loc = await LocationRepository.create({ name: 'Warehouse' });
    
    expect(loc.id).toBeDefined();
    expect(loc.name).toBe('Warehouse');
    expect(loc.sync_status).toBe('pending');
  });


  it('should soft delete a location and zero out inventory', async () => {
    const loc = await LocationRepository.create({ name: 'Pantry' });
    
    // Simulate onhand cache in this location
    await db.onhand_cache.add({
      item_id: 'item-1',
      location_id: loc.id,
      quantity: 50
    });
    
    await LocationRepository.delete(loc.id);
    
    // Verify soft delete
    const deleted = await LocationRepository.getById(loc.id);
    expect(deleted.deleted_at).toBeDefined();
    
    // Verify LedgerRepository called
    expect(LedgerRepository.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      type: 'CONSUME',
      location_id: loc.id,
      quantity: -50,
      note: 'System: Location Deleted'
    }));
  });
});
