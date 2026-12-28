import type { Database } from '../db/database.js';
import type { AuditEntry } from '../types.js';
import { nowIso } from '../util/dates.js';

export class AuditRepository {
  constructor(private readonly db: Database) {}

  log(actor: string, action: string, details?: string | null): void {
    this.db
      .prepare('INSERT INTO audit_log (actor, action, details, created_at) VALUES (?, ?, ?, ?)')
      .run(actor, action, details ?? null, nowIso());
  }

  recent(limit = 8): AuditEntry[] {
    return this.db
      .prepare('SELECT * FROM audit_log ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(limit) as unknown as AuditEntry[];
  }
}
