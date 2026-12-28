import type { ChecklistItem } from '../types.js';
import { lines } from './text.js';

/** Tolère l'ancien format (tableau de chaînes) comme le format actuel. */
export function parseChecklist(raw: string | null | undefined): ChecklistItem[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (typeof item === 'string') {
        const label = item.trim();
        return label ? [{ label, done: false }] : [];
      }
      if (item && typeof item === 'object') {
        const record = item as Record<string, unknown>;
        if (typeof record.label === 'string' && record.label.trim()) {
          return [{ label: record.label.trim(), done: record.done === true }];
        }
      }
      return [];
    });
  } catch {
    return [];
  }
}

export function serializeChecklist(items: ChecklistItem[]): string {
  return JSON.stringify(items.map((item) => ({ label: item.label, done: item.done })));
}

export function checklistFromLines(value: string): ChecklistItem[] {
  return lines(value).map((label) => ({ label, done: false }));
}

export function checklistToLines(items: ChecklistItem[]): string {
  return items.map((item) => item.label).join('\n');
}
