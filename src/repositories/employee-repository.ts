import type { Database } from '../db/database.js';
import type { Employee, EmployeeInput, LicenseCategory } from '../types.js';
import { LICENSE_CATEGORIES } from '../types.js';
import { nowIso } from '../util/dates.js';

interface EmployeeRow
  extends Omit<
    Employee,
    | 'active'
    | 'license_categories'
    | 'can_schedule'
    | 'can_fill_report'
    | 'can_send_client_email'
    | 'can_drive'
    | 'show_on_report'
    | 'google_calendar_sync'
    | 'manager_name'
  > {
  show_on_report: number;
  google_calendar_sync: number;
  active: number;
  license_categories: string;
  can_schedule: number;
  can_fill_report: number;
  can_send_client_email: number;
  can_drive: number;
  manager_name?: string | null;
}

function parseLicenses(raw: string | null | undefined): LicenseCategory[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is LicenseCategory =>
      (LICENSE_CATEGORIES as readonly string[]).includes(String(entry)),
    );
  } catch {
    return [];
  }
}

function mapRow(row: EmployeeRow): Employee {
  return {
    ...row,
    active: row.active === 1,
    license_categories: parseLicenses(row.license_categories),
    can_schedule: row.can_schedule === 1,
    can_fill_report: row.can_fill_report === 1,
    can_send_client_email: row.can_send_client_email === 1,
    show_on_report: row.show_on_report === 1,
    google_calendar_sync: row.google_calendar_sync === 1,
    can_drive: row.can_drive === 1,
    manager_name: row.manager_name ?? null,
  };
}

const SELECT_BASE = `
  SELECT e.*, m.name AS manager_name, u.username AS user_username
  FROM employees e
  LEFT JOIN employees m ON m.id = e.manager_id
  LEFT JOIN users u ON u.id = e.user_id
`;

function displayName(input: EmployeeInput): string {
  const name = `${input.firstName} ${input.lastName}`.trim();
  return name || 'Collaborateur';
}

export class EmployeeRepository {
  constructor(private readonly db: Database) {}

  list(): Employee[] {
    const rows = this.db
      .prepare(`${SELECT_BASE} ORDER BY e.active DESC, e.name COLLATE NOCASE ASC`)
      .all() as unknown as EmployeeRow[];
    return rows.map(mapRow);
  }

  active(): Employee[] {
    const rows = this.db
      .prepare(`${SELECT_BASE} WHERE e.active = 1 ORDER BY e.name COLLATE NOCASE ASC`)
      .all() as unknown as EmployeeRow[];
    return rows.map(mapRow);
  }

  get(id: number): Employee | null {
    const row = this.db
      .prepare(`${SELECT_BASE} WHERE e.id = ?`)
      .get(id) as unknown as EmployeeRow | undefined;
    return row ? mapRow(row) : null;
  }

  getByUserId(userId: number): Employee | null {
    const row = this.db
      .prepare(`${SELECT_BASE} WHERE e.user_id = ?`)
      .get(userId) as unknown as EmployeeRow | undefined;
    return row ? mapRow(row) : null;
  }

  create(input: EmployeeInput): Employee {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO employees
           (name, first_name, last_name, tone, active, license_categories, license_number,
            email_pro, email_personal, function, function_other, manager_id, user_id,
            show_on_report, google_calendar_id, google_calendar_sync,
            can_schedule, can_fill_report, can_send_client_email, can_drive,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        displayName(input),
        input.firstName,
        input.lastName,
        input.tone,
        input.active ? 1 : 0,
        JSON.stringify(input.licenseCategories),
        input.licenseNumber,
        input.emailPro,
        input.emailPersonal,
        input.function,
        input.functionOther,
        input.managerId,
        input.userId,
        input.showOnReport === false ? 0 : 1,
        input.googleCalendarId || null,
        input.googleCalendarSync ? 1 : 0,
        input.canSchedule ? 1 : 0,
        input.canFillReport ? 1 : 0,
        input.canSendClientEmail ? 1 : 0,
        input.canDrive ? 1 : 0,
        now,
        now,
      );

    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, input: EmployeeInput): Employee | null {
    const result = this.db
      .prepare(
        `UPDATE employees SET
           name = ?, first_name = ?, last_name = ?, tone = ?, active = ?,
           license_categories = ?, license_number = ?, email_pro = ?, email_personal = ?,
           function = ?, function_other = ?, manager_id = ?, user_id = ?, show_on_report = ?,
           google_calendar_id = ?, google_calendar_sync = ?,
           can_schedule = ?, can_fill_report = ?, can_send_client_email = ?, can_drive = ?,
           updated_at = ?
         WHERE id = ?`,
      )
      .run(
        displayName(input),
        input.firstName,
        input.lastName,
        input.tone,
        input.active ? 1 : 0,
        JSON.stringify(input.licenseCategories),
        input.licenseNumber,
        input.emailPro,
        input.emailPersonal,
        input.function,
        input.functionOther,
        input.managerId,
        input.userId,
        input.showOnReport === false ? 0 : 1,
        input.googleCalendarId || null,
        input.googleCalendarSync ? 1 : 0,
        input.canSchedule ? 1 : 0,
        input.canFillReport ? 1 : 0,
        input.canSendClientEmail ? 1 : 0,
        input.canDrive ? 1 : 0,
        nowIso(),
        id,
      );

    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  updatePhoto(id: number, filename: string | null): Employee | null {
    const result = this.db
      .prepare('UPDATE employees SET photo = ?, updated_at = ? WHERE id = ?')
      .run(filename, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM employees').get() as unknown as {
      count: number;
    };
    return Number(row.count);
  }
}
