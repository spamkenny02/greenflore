import type { Database } from '../db/database.js';
import type { VisitReport, VisitReportPhoto } from '../types.js';
import { nowIso } from '../util/dates.js';

interface PhotoRow {
  id: number;
  report_id: number;
  zone_id: string;
  filename: string;
  original_name: string;
  mime: string;
  size: number;
  caption: string;
  created_at: string;
}

function mapPhoto(row: PhotoRow): VisitReportPhoto {
  return {
    ...row,
    url: `/reports/${row.report_id}/photos/${row.id}`,
  };
}

export class VisitReportRepository {
  constructor(private readonly db: Database) {}

  list(): VisitReport[] {
    return this.db
      .prepare('SELECT * FROM visit_reports ORDER BY updated_at DESC, id DESC')
      .all() as unknown as VisitReport[];
  }

  get(id: number): VisitReport | null {
    const row = this.db
      .prepare('SELECT * FROM visit_reports WHERE id = ?')
      .get(id) as unknown as VisitReport | undefined;
    return row ?? null;
  }

  create(state: string, clientId: number | null, createdBy: number | null): VisitReport {
    const now = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO visit_reports (client_id, state, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(clientId, state, createdBy, now, now);
    return this.get(Number(result.lastInsertRowid))!;
  }

  update(id: number, state: string, clientId: number | null): VisitReport | null {
    const result = this.db
      .prepare('UPDATE visit_reports SET state = ?, client_id = ?, updated_at = ? WHERE id = ?')
      .run(state, clientId, nowIso(), id);
    return Number(result.changes) > 0 ? this.get(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM visit_reports WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  photos(reportId: number): VisitReportPhoto[] {
    const rows = this.db
      .prepare('SELECT * FROM visit_report_photos WHERE report_id = ? ORDER BY id ASC')
      .all(reportId) as unknown as PhotoRow[];
    return rows.map(mapPhoto);
  }

  getPhoto(reportId: number, photoId: number): VisitReportPhoto | null {
    const row = this.db
      .prepare('SELECT * FROM visit_report_photos WHERE report_id = ? AND id = ?')
      .get(reportId, photoId) as unknown as PhotoRow | undefined;
    return row ? mapPhoto(row) : null;
  }

  createPhoto(
    reportId: number,
    input: {
      zoneId: string;
      filename: string;
      originalName: string;
      mime: string;
      size: number;
      caption?: string;
    },
  ): VisitReportPhoto {
    const result = this.db
      .prepare(
        `INSERT INTO visit_report_photos
           (report_id, zone_id, filename, original_name, mime, size, caption, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        reportId,
        input.zoneId,
        input.filename,
        input.originalName,
        input.mime,
        input.size,
        input.caption ?? '',
        nowIso(),
      );
    return this.getPhoto(reportId, Number(result.lastInsertRowid))!;
  }

  updatePhotoCaption(reportId: number, photoId: number, caption: string): VisitReportPhoto | null {
    const result = this.db
      .prepare('UPDATE visit_report_photos SET caption = ? WHERE report_id = ? AND id = ?')
      .run(caption, reportId, photoId);
    return Number(result.changes) > 0 ? this.getPhoto(reportId, photoId) : null;
  }

  deletePhoto(reportId: number, photoId: number): boolean {
    const result = this.db
      .prepare('DELETE FROM visit_report_photos WHERE report_id = ? AND id = ?')
      .run(reportId, photoId);
    return Number(result.changes) > 0;
  }
}
