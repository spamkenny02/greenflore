import type { CustomFieldValue, CustomFields } from '../types.js';

export function parseCustomFields(raw: string | null | undefined): CustomFields {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

    const result: CustomFields = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (typeof entry === 'string' || typeof entry === 'boolean') result[key] = entry;
    }
    return result;
  } catch {
    return {};
  }
}

export function serializeCustomFields(fields: CustomFields): string {
  return JSON.stringify(fields);
}

/** Valeur d'un champ personnalisé pour un input HTML. */
export function customFieldToInput(value: CustomFieldValue | undefined): string {
  if (typeof value === 'boolean') return value ? 'on' : '';
  return value ?? '';
}
