import type { Database } from '../db/database.js';
import type {
  BillingStatus,
  Intervention,
  InterventionInput,
  InterventionStatus,
} from '../types.js';
import { parseChecklist, serializeChecklist } from '../util/checklist.js';
import { parseCustomFields, serializeCustomFields } from '../util/custom-fields.js';
import { addMinutes, nowIso } from '../util/dates.js';

interface InterventionRow extends Omit<Intervention, 'checklist' | 'custom_fields'> {
  checklist: string;
  custom_fields: string;
}

function mapRow(row: InterventionRow): Intervention {
  return {
    ...row,
    checklist: parseChecklist(row.checklist),
    custom_fields: parseCustomFields(row.custom_fields),
  };
}

const SELECT_BASE = `
  SELECT i.*,
    COALESCE(NULLIF(c.display_name, ''), c.name) AS client_name,
    c.company AS client_company,
    e.name AS assigned_employee_name
  FROM interventions i
  JOIN clients c ON c.id = i.client_id
  LEFT JOIN employees e ON e.id = i.assigned_employee_id
`;

export interface InterventionFilters {
  from?: string;
  to?: string;
  clientId?: number;
  status?: InterventionStatus;
  search?: string;
  limit?: number;
  order?: 'asc' | 'desc';
}

export interface InterventionCounts {
  total: number;
  planned: number;
  done: number;
  cancelled: number;
  overdue: number;
  week: number;
}

export class InterventionRepository {
  constructor(private readonly db: Database) {}

  private query(filters: InterventionFilters = {}): Intervention[] {
    const where: string[] = [];
    const params: Array<string | number> = [];

    if (filters.from) {
      where.push('i.scheduled_at >= ?');
      params.push(filters.from);
    }
    if (filters.to) {
      where.push('i.scheduled_at < ?');
      params.push(filters.to);
    }
    if (filters.clientId) {
      where.push('i.client_id = ?');
      params.push(filters.clientId);
    }
    if (filters.status) {
      where.push('i.status = ?');
      params.push(filters.status);
    }
    if (filters.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      where.push(
        `(i.title LIKE ? OR c.name LIKE ? OR COALESCE(c.company, '') LIKE ? OR COALESCE(i.address, '') LIKE ?)`,
      );
      params.push(like, like, like, like);
    }

    let sql = SELECT_BASE;
    if (where.length > 0) sql += ` WHERE ${where.join(' AND ')}`;
    sql +=
      filters.order === 'desc'
        ? ' ORDER BY i.scheduled_at DESC, i.id DESC'
        : ' ORDER BY i.scheduled_at ASC, i.id ASC';
    if (filters.limit) {
      sql += ' LIMIT ?';
      params.push(filters.limit);
    }

    const rows = this.db.prepare(sql).all(...params) as unknown as InterventionRow[];
    return rows.map(mapRow);
  }

  list(filters: InterventionFilters = {}): Intervention[] {
    return this.query(filters);
  }

  byClient(clientId: number): Intervention[] {
    return this.query({ clientId });
  }

  upcoming(limit = 6): Intervention[] {
    return this.query({ from: nowIso(), status: 'planned', limit });
  }

  get(id: number): Intervention | null {
    const row = this.db
      .prepare(`${SELECT_BASE} WHERE i.id = ?`)
      .get(id) as unknown as InterventionRow | undefined;
    return row ? mapRow(row) : null;
  }

  create(input: InterventionInput): Intervention {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO interventions
           (client_id, template_id, title, scheduled_at, duration_min, status,
            address, notes, checklist, custom_fields, phase, arrival_time, departure_time, workers,
            description, observations, done_at, done_on, responsible_name,
            responsible_signature, client_signature, assigned_employee_id, objective,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'planned', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.clientId,
        input.templateId,
        input.title,
        input.scheduledAt,
        input.durationMin,
        input.address,
        input.notes,
        serializeChecklist(input.checklist),
        serializeCustomFields(input.customFields),
        input.phase,
        input.arrivalTime,
        input.departureTime,
        input.workers,
        input.description,
        input.observations,
        input.doneAt,
        input.doneOn,
        input.responsibleName,
        input.responsibleSignature,
        input.clientSignature,
        input.assignedEmployeeId,
        input.objective,
        now,
        now,
      );

    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, input: InterventionInput): Intervention | null {
    const result = this.db
      .prepare(
        `UPDATE interventions
         SET client_id = ?, template_id = ?, title = ?, scheduled_at = ?, duration_min = ?,
             address = ?, notes = ?, checklist = ?, custom_fields = ?, phase = ?,
             arrival_time = ?, departure_time = ?, workers = ?, description = ?,
             observations = ?, done_at = ?, done_on = ?, responsible_name = ?,
             responsible_signature = ?, client_signature = ?, assigned_employee_id = ?,
             objective = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        input.clientId,
        input.templateId,
        input.title,
        input.scheduledAt,
        input.durationMin,
        input.address,
        input.notes,
        serializeChecklist(input.checklist),
        serializeCustomFields(input.customFields),
        input.phase,
        input.arrivalTime,
        input.departureTime,
        input.workers,
        input.description,
        input.observations,
        input.doneAt,
        input.doneOn,
        input.responsibleName,
        input.responsibleSignature,
        input.clientSignature,
        input.assignedEmployeeId,
        input.objective,
        nowIso(),
        id,
      );

    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  setStatus(id: number, status: InterventionStatus): Intervention | null {
    const result = this.db
      .prepare('UPDATE interventions SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  /** Déplace une intervention dans le planning (glisser-déposer). */
  reschedule(id: number, scheduledAt: string): Intervention | null {
    const result = this.db
      .prepare('UPDATE interventions SET scheduled_at = ?, updated_at = ? WHERE id = ?')
      .run(scheduledAt, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  /** Ajuste la durée d'une intervention (poignée de redimensionnement). */
  resize(id: number, durationMin: number): Intervention | null {
    const result = this.db
      .prepare('UPDATE interventions SET duration_min = ?, updated_at = ? WHERE id = ?')
      .run(durationMin, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  setBillingStatus(id: number, status: BillingStatus): Intervention | null {
    const result = this.db
      .prepare('UPDATE interventions SET billing_status = ?, updated_at = ? WHERE id = ?')
      .run(status, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  markSent(id: number): Intervention | null {
    const result = this.db
      .prepare('UPDATE interventions SET sent_at = ?, updated_at = ? WHERE id = ?')
      .run(nowIso(), nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  toggleChecklist(id: number, index: number): Intervention | null {
    const intervention = this.get(id);
    if (!intervention) return null;
    const item = intervention.checklist[index];
    if (!item) return intervention;

    intervention.checklist[index] = { ...item, done: !item.done };
    this.db
      .prepare('UPDATE interventions SET checklist = ?, updated_at = ? WHERE id = ?')
      .run(serializeChecklist(intervention.checklist), nowIso(), id);

    return intervention;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM interventions WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  counts(): InterventionCounts {
    const now = nowIso();
    const weekEnd = addMinutes(now, 7 * 24 * 60);
    const row = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'planned' THEN 1 ELSE 0 END), 0) AS planned,
           COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS done,
           COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
           COALESCE(SUM(CASE WHEN status = 'planned' AND scheduled_at < ? THEN 1 ELSE 0 END), 0) AS overdue,
           COALESCE(SUM(CASE WHEN status = 'planned' AND scheduled_at >= ? AND scheduled_at < ? THEN 1 ELSE 0 END), 0) AS week
         FROM interventions`,
      )
      .get(now, now, weekEnd) as unknown as Record<string, number>;

    return {
      total: Number(row.total ?? 0),
      planned: Number(row.planned ?? 0),
      done: Number(row.done ?? 0),
      cancelled: Number(row.cancelled ?? 0),
      overdue: Number(row.overdue ?? 0),
      week: Number(row.week ?? 0),
    };
  }
}
