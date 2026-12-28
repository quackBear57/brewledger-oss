import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ItemRepository } from '../../repositories/ItemRepository';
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

describe('ItemRepository', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.clearAllMocks();
    
    vi.mocked(AuthService.getSession).mockResolvedValue({
      orgId: 'test-org',
      token: 'test-token'
    });
  });

  it('leaves items without a stock level out of stock work, but only once they hold none', async () => {
    const sugar = await ItemRepository.create({ name: 'Sugar', category: 'Other' });
    await db.onhand_cache.add({ item_id: sugar.id, location_id: 'loc-1', quantity: 2 });
    await expect(ItemRepository.update(sugar.id, { track_stock: false })).rejects.toThrow('still has stock');
    await db.onhand_cache.clear();
    await ItemRepository.update(sugar.id, { track_stock: false });
    expect(await ItemRepository.getTracked()).toHaveLength(0);
    expect(await ItemRepository.getAll()).toHaveLength(1);
  });

  it('always keeps a stock level for beer and packaging', async () => {
    const keg = await ItemRepository.create({ name: 'Keg', category: 'Packaging', track_stock: false });
    expect(keg.track_stock).toBe(true);
    expect((await ItemRepository.update(keg.id, { track_stock: false })).track_stock).toBe(true);
  });

  it('should create and retrieve an item', async () => {
    const item = await ItemRepository.create({ name: 'Malt' });
    
    expect(item.id).toBeDefined();
    expect(item.name).toBe('Malt');
    expect(item.org_id).toBe('test-org');
    
    const retrieved = await ItemRepository.getById(item.id);
    expect(retrieved.name).toBe('Malt');
  });

  it('should update an item', async () => {
    const item = await ItemRepository.create({ name: 'Malt' });
    const updated = await ItemRepository.update(item.id, { name: 'Pale Ale Malt' });
    
    expect(updated.name).toBe('Pale Ale Malt');
    expect(updated.version).toBeGreaterThan(item.version);
  });

  it('should soft delete an item and zero out inventory', async () => {
    const item = await ItemRepository.create({ name: 'Hops' });
    
    // Simulate onhand cache
    await db.onhand_cache.add({
      item_id: item.id,
      location_id: 'loc-1',
      quantity: 10
    });
    
    await ItemRepository.delete(item.id);
    
    // Verify soft delete
    const deleted = await ItemRepository.getById(item.id);
    expect(deleted.deleted_at).toBeDefined();
    
    // Verify LedgerRepository called to consume stock
    expect(LedgerRepository.addEntry).toHaveBeenCalledWith(expect.objectContaining({
      type: 'CONSUME',
      item_id: item.id,
      quantity: -10,
      note: 'System: Item Deleted'
    }));
  });

  it('uses one beer for all versions of a recipe', async () => {
    await db.recipes.bulkAdd([
      { id: 'v1', name: 'Juicy', org_id: 'test-org' },
      { id: 'v2', name: 'Juicy', family_id: 'v1', org_id: 'test-org' },
      { id: 'other', name: 'Porter', org_id: 'test-org' }
    ]);
    const beer = await ItemRepository.getOrCreateBeerItemForBatch({ name: 'Batch 1', recipe_id: 'v1' });
    expect((await ItemRepository.getOrCreateBeerItemForBatch({ name: 'Batch 2', recipe_id: 'v2' })).id).toBe(beer.id);
    expect((await ItemRepository.getOrCreateBeerItemForBatch({ name: 'Batch 3', recipe_id: 'other' })).id).not.toBe(beer.id);
  });
});
