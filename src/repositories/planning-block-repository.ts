import type { Database } from '../db/database.js';
import type { PlanningBlock, PlanningBlockInput } from '../types.js';
import { nowIso } from '../util/dates.js';

const SELECT_BASE = `
  SELECT b.*, e.name AS employee_name
  FROM planning_blocks b
  LEFT JOIN employees e ON e.id = b.employee_id
`;

export class PlanningBlockRepository {
  constructor(private readonly db: Database) {}

  /** Événements qui chevauchent la plage [from, to). */
  listBetween(from: string, to: string): PlanningBlock[] {
    return this.db
      .prepare(
        `${SELECT_BASE}
         WHERE b.starts_at < ? AND b.ends_at > ?
         ORDER BY b.starts_at ASC, b.id ASC`,
      )
      .all(to, from) as unknown as PlanningBlock[];
  }

  listUpcoming(limit = 20): PlanningBlock[] {
    return this.db
      .prepare(
        `${SELECT_BASE}
         WHERE b.ends_at >= ?
         ORDER BY b.starts_at ASC, b.id ASC
         LIMIT ?`,
      )
      .all(nowIso(), limit) as unknown as PlanningBlock[];
  }

  get(id: number): PlanningBlock | null {
    const row = this.db
      .prepare(`${SELECT_BASE} WHERE b.id = ?`)
      .get(id) as unknown as PlanningBlock | undefined;
    return row ?? null;
  }

  create(input: PlanningBlockInput): PlanningBlock {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO planning_blocks
           (employee_id, type, title, starts_at, ends_at, notes, reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.employeeId,
        input.type,
        input.title,
        input.startsAt,
        input.endsAt,
        input.notes,
        input.reason,
        now,
        now,
      );
    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, input: PlanningBlockInput): PlanningBlock | null {
    const result = this.db
      .prepare(
        `UPDATE planning_blocks
         SET employee_id = ?, type = ?, title = ?, starts_at = ?, ends_at = ?,
             notes = ?, reason = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        input.employeeId,
        input.type,
        input.title,
        input.startsAt,
        input.endsAt,
        input.notes,
        input.reason,
        nowIso(),
        id,
      );
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  /** Blocages qui chevauchent [start, end) pour un ou plusieurs collaborateurs. */
  findConflicts(employeeIds: number[], start: string, end: string): PlanningBlock[] {
    const ids = [...new Set(employeeIds)].filter(
      (id) => Number.isSafeInteger(id) && id > 0,
    );
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(', ');
    return this.db
      .prepare(
        `${SELECT_BASE}
         WHERE b.employee_id IN (${placeholders})
           AND b.starts_at < ?
           AND b.ends_at > ?
         ORDER BY b.starts_at ASC`,
      )
      .all(...ids, end, start) as unknown as PlanningBlock[];
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM planning_blocks WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM planning_blocks')
      .get() as unknown as { count: number };
    return Number(row.count);
  }
}
