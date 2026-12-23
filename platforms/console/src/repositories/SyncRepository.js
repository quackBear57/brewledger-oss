import { db, SYNC_TABLES } from '../db';

export const SyncRepository = {
  /** Number of local changes the server has not accepted yet. */
  async countPending() {
    const counts = await Promise.all(
      SYNC_TABLES.map(table => db.table(table).where('sync_status').equals('pending').count())
    );
    return counts.reduce((sum, n) => sum + n, 0);
  },

  async getIssues() {
    const issues = await db.sync_issues.toArray();
    return issues.sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  /** Send the refused edit again, on top of what the server has now. */
  async retryIssue(key) {
    await db.transaction('rw', [...SYNC_TABLES, 'sync_issues'], async () => {
      const issue = await db.sync_issues.get(key);
      if (!issue) return;
      const current = await db.table(issue.table).get(issue.record_id);
      const base = current?.base_version ?? 0;
      await db.table(issue.table).put({
        ...issue.record,
        sync_status: 'pending',
        base_version: base,
        version: Math.max(issue.record.version || 0, base) + 1,
        updated_at: new Date().toISOString()
      });
      await db.sync_issues.delete(key);
    });
  },

  /** Drop the refused edit and keep the server's copy, if it has one. */
  async discardIssue(key) {
    await db.transaction('rw', [...SYNC_TABLES, 'sync_issues'], async () => {
      const issue = await db.sync_issues.get(key);
      if (!issue) return;
      const current = await db.table(issue.table).get(issue.record_id);
      if (current?.sync_status === 'rejected') await db.table(issue.table).delete(issue.record_id);
      await db.sync_issues.delete(key);
    });
  }
};
