import type { Database } from '../db/database.js';
import type { ClientContact, ClientContactInput } from '../types.js';
import { nowIso } from '../util/dates.js';

export class ClientContactRepository {
  constructor(private readonly db: Database) {}

  listByClient(clientId: number): ClientContact[] {
    return this.db
      .prepare(
        `SELECT * FROM client_contacts
         WHERE client_id = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(clientId) as unknown as ClientContact[];
  }

  listAll(): ClientContact[] {
    return this.db
      .prepare('SELECT * FROM client_contacts ORDER BY client_id ASC, created_at ASC, id ASC')
      .all() as unknown as ClientContact[];
  }

  /** Contacts de plusieurs clients en une requête (liste des clients). */
  listByClientIds(clientIds: number[]): ClientContact[] {
    const ids = [...new Set(clientIds)].filter(
      (id) => Number.isSafeInteger(id) && id > 0,
    );
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(', ');
    return this.db
      .prepare(
        `SELECT * FROM client_contacts
         WHERE client_id IN (${placeholders})
         ORDER BY client_id ASC, created_at ASC, id ASC`,
      )
      .all(...ids) as unknown as ClientContact[];
  }

  get(id: number): ClientContact | null {
    const row = this.db
      .prepare('SELECT * FROM client_contacts WHERE id = ?')
      .get(id) as unknown as ClientContact | undefined;
    return row ?? null;
  }

  create(clientId: number, input: ClientContactInput): ClientContact {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO client_contacts
           (client_id, name, role, address, phone, email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        clientId,
        input.name,
        input.role,
        input.address,
        input.phone,
        input.email,
        now,
        now,
      );

    return this.get(Number(result.lastInsertRowid))!;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM client_contacts WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM client_contacts')
      .get() as unknown as { count: number };
    return Number(row.count);
  }
}
