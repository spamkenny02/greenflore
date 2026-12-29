import type { Database } from '../db/database.js';
import type { User, UserInput, UserRecord } from '../types.js';
import { nowIso } from '../util/dates.js';

interface UserRow {
  id: number;
  username: string;
  password_hash?: string;
  role: User['role'];
  can_send_client_email: number;
  can_write_report: number;
  active: number;
  created_at: string;
  updated_at: string;
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    can_send_client_email: row.can_send_client_email === 1,
    can_write_report: row.can_write_report === 1,
    active: row.active === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapRecord(row: UserRow): UserRecord {
  return { ...mapUser(row), password_hash: row.password_hash ?? '' };
}

const PUBLIC_COLUMNS =
  'id, username, role, can_send_client_email, can_write_report, active, created_at, updated_at';

export class UserRepository {
  constructor(private readonly db: Database) {}

  list(): User[] {
    const rows = this.db
      .prepare(`SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY username COLLATE NOCASE ASC`)
      .all() as unknown as UserRow[];
    return rows.map(mapUser);
  }

  get(id: number): User | null {
    const row = this.db
      .prepare(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`)
      .get(id) as unknown as UserRow | undefined;
    return row ? mapUser(row) : null;
  }

  findByUsername(username: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
      .get(username) as unknown as UserRow | undefined;
    return row ? mapRecord(row) : null;
  }

  create(
    input: UserInput & { passwordHash: string },
  ): User {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO users
           (username, password_hash, role, can_send_client_email, can_write_report,
            active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.username,
        input.passwordHash,
        input.role,
        input.canSendClientEmail ? 1 : 0,
        input.canWriteReport ? 1 : 0,
        input.active ? 1 : 0,
        now,
        now,
      );

    return this.get(Number(result.lastInsertRowid))!;
  }

  update(
    id: number,
    input: UserInput & { passwordHash?: string | null },
  ): User | null {
    const hasPassword = Boolean(input.passwordHash);
    const result = this.db
      .prepare(
        `UPDATE users SET
           username = ?, role = ?, can_send_client_email = ?, can_write_report = ?,
           active = ?, password_hash = CASE WHEN ? THEN ? ELSE password_hash END,
           updated_at = ?
         WHERE id = ?`,
      )
      .run(
        input.username,
        input.role,
        input.canSendClientEmail ? 1 : 0,
        input.canWriteReport ? 1 : 0,
        input.active ? 1 : 0,
        hasPassword ? 1 : 0,
        input.passwordHash ?? '',
        nowIso(),
        id,
      );

    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM users').get() as unknown as {
      count: number;
    };
    return Number(row.count);
  }

  countAdmins(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1")
      .get() as unknown as { count: number };
    return Number(row.count);
  }

  /** Crée le premier administrateur depuis la configuration, si aucun compte n'existe. */
  ensureAdmin(username: string, passwordHash: string): User | null {
    if (this.count() > 0) return null;
    return this.create({
      username,
      passwordHash,
      role: 'admin',
      canSendClientEmail: true,
      canWriteReport: true,
      active: true,
    });
  }
}
