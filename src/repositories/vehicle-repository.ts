import type { Database } from '../db/database.js';
import type { Vehicle, VehicleInput } from '../types.js';
import { nowIso } from '../util/dates.js';

interface VehicleRow extends Omit<Vehicle, 'active'> {
  active: number;
}

function mapRow(row: VehicleRow): Vehicle {
  return { ...row, active: row.active === 1 };
}

export class VehicleRepository {
  constructor(private readonly db: Database) {}

  list(): Vehicle[] {
    const rows = this.db
      .prepare('SELECT * FROM vehicles ORDER BY active DESC, registration COLLATE NOCASE ASC')
      .all() as unknown as VehicleRow[];
    return rows.map(mapRow);
  }

  get(id: number): Vehicle | null {
    const row = this.db
      .prepare('SELECT * FROM vehicles WHERE id = ?')
      .get(id) as unknown as VehicleRow | undefined;
    return row ? mapRow(row) : null;
  }

  create(input: VehicleInput): Vehicle {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO vehicles (type, model, registration, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.type,
        input.model,
        input.registration,
        input.active ? 1 : 0,
        now,
        now,
      );
    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, input: VehicleInput): Vehicle | null {
    const result = this.db
      .prepare(
        `UPDATE vehicles
         SET type = ?, model = ?, registration = ?, active = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        input.type,
        input.model,
        input.registration,
        input.active ? 1 : 0,
        nowIso(),
        id,
      );
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM vehicles').get() as unknown as {
      count: number;
    };
    return Number(row.count);
  }
}
