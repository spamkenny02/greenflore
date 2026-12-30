import type { Database } from '../db/database.js';
import type { Client, ClientInput, ClientKind } from '../types.js';
import { nowIso } from '../util/dates.js';

const SELECT_BASE = `
  SELECT c.*,
    (SELECT COUNT(*) FROM interventions i WHERE i.client_id = c.id) AS intervention_count,
    (SELECT COUNT(*) FROM client_contacts cc WHERE cc.client_id = c.id) AS contact_count
  FROM clients c
`;

const ORDER_BY = ` ORDER BY COALESCE(NULLIF(c.display_name, ''), c.name) COLLATE NOCASE ASC`;

function inputValues(input: ClientInput): Array<string | number | null> {
  return [
    input.name,
    input.displayName,
    input.company,
    input.kind,
    input.email,
    input.phone,
    input.address,
    input.postalCode,
    input.city,
    input.notes,
    input.reference,
    input.contractNumber,
    input.contractStartedOn,
    input.contractLastOn,
    input.sapStatus,
    input.visitsPerYear,
    input.estimatedMinutes,
    input.monthlyAmountCents,
    input.annualAmountCents,
    input.contractReviewOn,
    input.signedOn,
    input.remarks,
    input.contactName,
    input.contactRole,
    input.contactAddress,
    JSON.stringify(input.extra ?? {}),
  ];
}

const INSERT_SQL = `
  INSERT INTO clients (
    name, display_name, company, kind, email, phone, address, postal_code, city, notes,
    reference, contract_number, contract_started_on, contract_last_on, sap_status,
    visits_per_year, estimated_minutes, monthly_amount_cents, annual_amount_cents,
    contract_review_on, signed_on, remarks, contact_name, contact_role, contact_address,
    extra, created_at, updated_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?
  )
`;

const UPDATE_SQL = `
  UPDATE clients SET
    name = ?, display_name = ?, company = ?, kind = ?, email = ?, phone = ?,
    address = ?, postal_code = ?, city = ?, notes = ?,
    reference = ?, contract_number = ?, contract_started_on = ?, contract_last_on = ?,
    sap_status = ?, visits_per_year = ?, estimated_minutes = ?,
    monthly_amount_cents = ?, annual_amount_cents = ?, contract_review_on = ?,
    signed_on = ?, remarks = ?, contact_name = ?, contact_role = ?, contact_address = ?,
    extra = ?, updated_at = ?
  WHERE id = ?
`;

export class ClientRepository {
  constructor(private readonly db: Database) {}

  list(search = '', kind?: ClientKind): Client[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    const term = search.trim();

    if (term) {
      const like = `%${term}%`;
      conditions.push(`(
        c.name LIKE ?
        OR COALESCE(c.display_name, '') LIKE ?
        OR COALESCE(c.company, '') LIKE ?
        OR COALESCE(c.email, '') LIKE ?
        OR COALESCE(c.phone, '') LIKE ?
        OR COALESCE(c.city, '') LIKE ?
        OR COALESCE(c.postal_code, '') LIKE ?
        OR COALESCE(c.reference, '') LIKE ?
      )`);
      params.push(like, like, like, like, like, like, like, like);
    }

    if (kind) {
      conditions.push('c.kind = ?');
      params.push(kind);
    }

    const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
    return this.db
      .prepare(`${SELECT_BASE}${where}${ORDER_BY}`)
      .all(...params) as unknown as Client[];
  }

  recent(limit = 5): Client[] {
    return this.db
      .prepare(
        `SELECT c.*,
           (SELECT COUNT(*) FROM interventions i WHERE i.client_id = c.id) AS intervention_count,
           (SELECT COUNT(*) FROM client_contacts cc WHERE cc.client_id = c.id) AS contact_count
         FROM clients c
         ORDER BY c.created_at DESC
         LIMIT ?`,
      )
      .all(limit) as unknown as Client[];
  }

  get(id: number): Client | null {
    const row = this.db
      .prepare(`${SELECT_BASE} WHERE c.id = ?`)
      .get(id) as unknown as Client | undefined;
    return row ?? null;
  }

  create(input: ClientInput): Client {
    const now = nowIso();
    const result = this.db
      .prepare(INSERT_SQL)
      .run(...inputValues(input), now, now);

    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, input: ClientInput): Client | null {
    const result = this.db
      .prepare(UPDATE_SQL)
      .run(...inputValues(input), nowIso(), id);

    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  /** Supprime tous les clients (contacts et interventions en cascade). */
  deleteAll(): number {
    const result = this.db.prepare('DELETE FROM clients').run();
    return Number(result.changes);
  }

  /** Supprime une sélection de clients (contacts et interventions en cascade). */
  deleteMany(ids: number[]): number {
    const clean = [...new Set(ids)].filter((id) => Number.isSafeInteger(id) && id > 0);
    if (clean.length === 0) return 0;
    const placeholders = clean.map(() => '?').join(', ');
    const result = this.db
      .prepare(`DELETE FROM clients WHERE id IN (${placeholders})`)
      .run(...clean);
    return Number(result.changes);
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM clients').get() as unknown as {
      count: number;
    };
    return Number(row.count);
  }
}
