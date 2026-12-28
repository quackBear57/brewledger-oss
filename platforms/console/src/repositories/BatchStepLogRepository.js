import { v5 as uuidv5 } from 'uuid';
import { db } from '../db';
import { AuthService } from '../services/AuthService';

const NAMESPACE = '5f0c1a52-6a0e-4c0b-9d52-3f1d2b7c8e14';

/** Notes and times recorded while brewing, one record per recipe step or ingredient addition. */
export const BatchStepLogRepository = {
  /** The same on every device, so two people logging one step edit one record. */
  idFor(batchId, key) {
    return uuidv5(`${batchId}:${key}`, NAMESPACE);
  },

  async getByBatchId(batchId) {
    return await db.batch_step_logs.where('batch_id').equals(batchId).filter(log => !log.deleted_at).toArray();
  },

  /** `label` is kept so the entry still makes sense after the recipe is edited. */
  async save({ id, batchId, label, notes, loggedAt }) {
    const session = await AuthService.getSession();
    const now = new Date().toISOString();
    const current = await db.batch_step_logs.get(id);
    const log = {
      created_at: now,
      ...current,
      id,
      batch_id: batchId,
      org_id: session?.orgId ?? null,
      label,
      notes: notes || '',
      logged_at: loggedAt || null,
      updated_at: now,
      sync_status: 'pending',
      version: (current?.version || 0) + 1
    };
    await db.batch_step_logs.put(log);
    return log;
  }
};
