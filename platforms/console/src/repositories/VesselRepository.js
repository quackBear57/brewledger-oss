import { db } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { AuthService } from '../services/AuthService';
import { BatchLocationRepository } from './BatchLocationRepository';
import { LocationRepository } from './LocationRepository';

const getContext = async () => {
  const session = await AuthService.getSession();
  return {
    orgId: session ? session.orgId : null,
    now: new Date().toISOString()
  };
};

export const VesselRepository = {
  /** Include deleted vessels only to name them in past records. */
  async getAll({ includeDeleted = false } = {}) {
    const { orgId } = await getContext();
    const vessels = orgId
      ? db.vessels.where('org_id').equals(orgId)
      : db.vessels.filter(v => !v.org_id);
    return await vessels.filter(v => includeDeleted || !v.deleted_at).toArray();
  },

  async getById(id) {
    return await db.vessels.get(id);
  },

  async create(vessel) {
    const { orgId, now } = await getContext();
    const newVessel = {
      ...vessel,
      id: uuidv4(),
      org_id: orgId,
      created_at: now,
      updated_at: now,
      sync_status: 'pending',
      version: 1
    };
    
    await db.vessels.add(newVessel);
    return newVessel;
  },

  async update(id, updates) {
    const { now } = await getContext();
    const current = await this.getById(id);
    const updated = {
      ...updates,
      updated_at: now,
      sync_status: 'pending',
      version: (current && current.version ? current.version : 0) + 1
    };
    
    await db.vessels.update(id, updated);
    return await this.getById(id);
  },

  /** Also deletes the location that was created with the vessel. Throws while anything is in it. */
  async delete(id) {
    const { now } = await getContext();
    const current = await this.getById(id);
    if (!current || current.deleted_at) return;

    const batches = await BatchLocationRepository.getBatchesInVessel(id);
    if (batches.length) {
      throw new Error(`${current.name} is assigned to ${batches.map(b => b.name).join(', ')}. Move or delete ${batches.length === 1 ? 'that batch' : 'those batches'} first.`);
    }
    const locationId = current.location_id;
    if (locationId) {
      const stock = await db.onhand_cache.where('location_id').equals(locationId).toArray();
      if (stock.some(entry => Math.abs(entry.quantity) > 1e-6)) {
        throw new Error(`${current.name} still has stock in it. Transfer or remove it first.`);
      }
      const shared = await db.vessels.filter(v => v.id !== id && v.location_id === locationId && !v.deleted_at).count();
      if (!shared) await LocationRepository.delete(locationId);
    }

    await db.vessels.update(id, {
      deleted_at: now,
      updated_at: now,
      sync_status: 'pending',
      version: (current.version || 0) + 1
    });
  }
};
