import { z } from 'zod';
import type { Database } from '../db/database.js';
import type { SheetConfig } from '../types.js';
import { normalizeHeader } from '../util/data.js';
import { nowIso } from '../util/dates.js';
import { WORK_TYPES } from '../util/work-types.js';

export const SHEET_CONFIG_KEY = 'intervention_sheet';

const idSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,60}$/, 'Identifiant invalide (lettres, chiffres, - et _).');

const fieldSchema = z.object({
  id: idSchema,
  type: z.enum(['checkbox', 'text', 'textarea', 'number', 'date', 'time']),
  label: z.string().trim().min(1, 'Un champ doit avoir un libellé.').max(120),
  placeholder: z.string().trim().max(200).default(''),
});

const sectionSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, 'Une rubrique doit avoir un titre.').max(120),
  description: z.string().trim().max(300).default(''),
  fields: z.array(fieldSchema).max(40),
});

export const sheetConfigSchema = z
  .object({
    workTypes: z
      .array(z.string().trim().min(1, 'Une case ne peut pas être vide.').max(80))
      .min(1, 'Ajoute au moins une case au détail.')
      .max(40),
    sections: z.array(sectionSchema).max(20),
  })
  .superRefine((config, ctx) => {
    const works = config.workTypes.map((work) => normalizeHeader(work));
    if (new Set(works).size !== works.length) {
      ctx.addIssue({ code: 'custom', message: 'Les cases du détail doivent être uniques.' });
    }

    const ids = [
      ...config.sections.map((section) => section.id),
      ...config.sections.flatMap((section) => section.fields.map((field) => field.id)),
    ];
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'Les identifiants de rubrique/champ doivent être uniques.' });
    }
  });

export function defaultSheetConfig(): SheetConfig {
  return { workTypes: [...WORK_TYPES], sections: [] };
}

export class SheetConfigService {
  constructor(private readonly db: Database) {}

  get(): SheetConfig {
    const row = this.db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(SHEET_CONFIG_KEY) as unknown as { value?: string } | undefined;

    if (!row?.value) return defaultSheetConfig();

    try {
      const parsed = sheetConfigSchema.safeParse(JSON.parse(row.value));
      return parsed.success ? parsed.data : defaultSheetConfig();
    } catch {
      return defaultSheetConfig();
    }
  }

  save(input: unknown): SheetConfig {
    const parsed = sheetConfigSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.join('.');
      throw new Error(
        issue ? `${path ? `${path} : ` : ''}${issue.message}` : 'Configuration invalide.',
      );
    }

    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE
           SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(SHEET_CONFIG_KEY, JSON.stringify(parsed.data), nowIso());

    return parsed.data;
  }

  reset(): SheetConfig {
    this.db.prepare('DELETE FROM app_settings WHERE key = ?').run(SHEET_CONFIG_KEY);
    return this.get();
  }
}
