/**
 * Who belongs to which brewery, and as what. Roles are 'admin' and 'user'.
 *
 * `source` says where access came from: 'manual' (an admin added them) or 'sso' (sign-in provider
 * groups). They are separate rows, so a group change never removes access an admin gave. Someone
 * with both has the higher role.
 */

const ROLES = ['admin', 'user'];

/** Create the table and, the first time, give every existing user their current brewery and role. */
async function ensureMemberships(db) {
  const exec = (sql) => new Promise((resolve, reject) => db.exec(sql, (e) => (e ? reject(e) : resolve())));
  const exists = await new Promise((resolve, reject) => {
    db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'memberships'", (e, row) => (e ? reject(e) : resolve(!!row)));
  });
  if (exists) return;
  try {
    await exec(`BEGIN IMMEDIATE;
      CREATE TABLE memberships (
        org_id TEXT NOT NULL REFERENCES orgs(id),
        user_id TEXT NOT NULL REFERENCES users(id),
        source TEXT NOT NULL CHECK (source IN ('manual', 'sso')),
        role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
        created_at TEXT NOT NULL,
        PRIMARY KEY (org_id, user_id, source)
      );
      CREATE INDEX idx_memberships_user ON memberships(user_id);
      INSERT INTO memberships (org_id, user_id, source, role, created_at)
        SELECT u.org_id, u.id, 'manual', CASE WHEN u.role = 'admin' THEN 'admin' ELSE 'user' END,
               COALESCE(u.created_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        FROM users u JOIN orgs o ON o.id = u.org_id
        WHERE COALESCE(u.deleted, 0) = 0;
      COMMIT;`);
  } catch (e) {
    await exec('ROLLBACK').catch(() => {});
    throw e;
  }
}

function createMemberships({ run, get, all }) {
  // 'admin' sorts before 'user', so MIN picks the higher role
  return {
    /** 'admin', 'user' or null. */
    async roleIn(orgId, userId) {
      const row = await get('SELECT MIN(role) AS role FROM memberships WHERE org_id = ? AND user_id = ?', [orgId, userId]);
      return row?.role || null;
    },

    breweriesOf(userId) {
      return all(`SELECT o.id, o.name, MIN(m.role) AS role FROM memberships m JOIN orgs o ON o.id = m.org_id
        WHERE m.user_id = ? GROUP BY o.id ORDER BY o.name COLLATE NOCASE`, [userId]);
    },

    membersOf(orgId) {
      return all(`SELECT u.id, u.name, u.email, u.created_at, MIN(m.role) AS role,
          MAX(m.source = 'sso') AS from_groups, MAX(m.source = 'manual') AS added_here
        FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.org_id = ? AND COALESCE(u.deleted, 0) = 0 GROUP BY u.id ORDER BY u.created_at`, [orgId]);
    },

    set(orgId, userId, role, source = 'manual') {
      return run(`INSERT INTO memberships (org_id, user_id, source, role, created_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (org_id, user_id, source) DO UPDATE SET role = excluded.role`,
      [orgId, userId, source, role, new Date().toISOString()]);
    },

    /** Remove access from one source, or all of it, and end sessions here if none is left. */
    async remove(orgId, userId, source = null) {
      await run('DELETE FROM memberships WHERE org_id = ? AND user_id = ? AND (? IS NULL OR source = ?)', [orgId, userId, source, source]);
      await run(`DELETE FROM sessions WHERE org_id = ? AND user_id = ?
        AND NOT EXISTS (SELECT 1 FROM memberships WHERE org_id = ? AND user_id = ?)`, [orgId, userId, orgId, userId]);
    },
  };
}

module.exports = { ROLES, ensureMemberships, createMemberships };
