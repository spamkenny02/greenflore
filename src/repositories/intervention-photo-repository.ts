import type { Database } from '../db/database.js';
import type { InterventionPhoto } from '../types.js';
import { nowIso } from '../util/dates.js';

export interface PhotoInput {
  filename: string;
  originalName: string;
  mime: string;
  size: number;
}

export class InterventionPhotoRepository {
  constructor(private readonly db: Database) {}

  listByIntervention(interventionId: number): InterventionPhoto[] {
    return this.db
      .prepare(
        `SELECT * FROM intervention_photos
         WHERE intervention_id = ?
         ORDER BY created_at ASC, id ASC`,
      )
      .all(interventionId) as unknown as InterventionPhoto[];
  }

  listAll(): InterventionPhoto[] {
    return this.db
      .prepare('SELECT * FROM intervention_photos ORDER BY id ASC')
      .all() as unknown as InterventionPhoto[];
  }

  get(id: number): InterventionPhoto | null {
    const row = this.db
      .prepare('SELECT * FROM intervention_photos WHERE id = ?')
      .get(id) as unknown as InterventionPhoto | undefined;
    return row ?? null;
  }

  create(interventionId: number, input: PhotoInput): InterventionPhoto {
    const result = this.db
      .prepare(
        `INSERT INTO intervention_photos
           (intervention_id, filename, original_name, mime, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        interventionId,
        input.filename,
        input.originalName,
        input.mime,
        input.size,
        nowIso(),
      );

    return this.get(Number(result.lastInsertRowid))!;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM intervention_photos WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  count(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM intervention_photos')
      .get() as unknown as { count: number };
    return Number(row.count);
  }
}
