import { DateTime } from 'luxon';
import type { ClientKind } from '../types.js';

/** Nettoie une cellule : vide, « NR », « - » deviennent null. */
export function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\uFEFF/g, '')
    .trim();
  if (!text) return null;
  if (/^(nr|n\/r|n\.r\.|none|null|-+)$/i.test(text)) return null;
  return text;
}

/** Normalise un en-tête de colonne (majuscules, accents, espaces multiples…). */
export function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** « 1 192,00 € », « 1192 », 149.5 → centimes. */
export function parseAmountToCents(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) : null;
  }

  const raw = String(value).replace(/\u00a0/g, ' ').trim();
  if (!raw || /^[-–—\s€]*$/.test(raw)) return null;

  const cleaned = raw.replace(/[€\s]/g, '').replace(/,/g, '.');
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;

  const amount = Number.parseFloat(match[0]);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

/** Valeur d'input pour un montant en centimes. */
export function centsToInput(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? '' : (cents / 100).toFixed(2);
}

/** Affichage français : 14900 → « 149,00 € ». */
export function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  const fixed = (cents / 100).toFixed(2);
  const [whole, decimals] = fixed.split('.');
  const grouped = (whole ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return `${grouped},${decimals ?? '00'} €`;
}

/**
 * Durée : « 4h », « 1,5h », « 4 h 30 », 240 (minutes) → minutes.
 * `unit` décrit la valeur numérique brute (Excel).
 */
export function parseDurationMinutes(
  value: unknown,
  unit: 'hours' | 'minutes' = 'minutes',
): number | null {
  if (value === null || value === undefined || value === '') return null;

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return Math.round(unit === 'hours' ? value * 60 : value);
  }

  const raw = String(value)
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(',', '.');
  if (!raw) return null;

  const hourMatch = raw.match(/(\d+(?:\.\d+)?)\s*h(?:\s*(\d+))?/);
  if (hourMatch) {
    const hours = Number.parseFloat(hourMatch[1] ?? '0');
    const minutes = hourMatch[2] ? Number.parseInt(hourMatch[2], 10) : 0;
    return Math.round(hours * 60 + minutes);
  }

  const numberMatch = raw.match(/(\d+(?:\.\d+)?)/);
  if (!numberMatch) return null;
  const amount = Number.parseFloat(numberMatch[1]!);
  return Math.round(unit === 'hours' ? amount * 60 : amount);
}

/** Dates hétérogènes (Excel, JJ/MM/AAAA, ISO…) → AAAA-MM-JJ. */
export function parseFlexibleDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Numéro de série Excel (epoch 1899-12-30).
    const ms = Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  }

  const raw = String(value).trim();
  if (!raw) return null;

  const french = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (french) {
    let year = Number(french[3]);
    if (year < 100) year += year > 50 ? 1900 : 2000;
    const dt = DateTime.fromObject({
      day: Number(french[1]),
      month: Number(french[2]),
      year,
    });
    return dt.isValid ? dt.toISODate() : null;
  }

  const dt = DateTime.fromISO(raw, { locale: 'fr' });
  return dt.isValid ? dt.toISODate() : null;
}

/** « 93370 MONTFERMEIL » → code postal + ville. */
export function splitPostalCity(value: string | null | undefined): {
  postalCode: string | null;
  city: string | null;
} {
  const raw = (value ?? '').trim();
  if (!raw) return { postalCode: null, city: null };
  const match = raw.match(/^(\d{4,5})\s+(.+)$/);
  if (match) return { postalCode: match[1]!, city: match[2]!.trim() };
  return { postalCode: null, city: raw };
}

const COMPANY_PATTERN =
  /\b(sarl|sas|sasu|sci|scm|eurl|snc|gie|sa|association|groupe|agence|societe)\b/i;
const INSTITUTION_PATTERN =
  /\b(mairie|commune|administration|departement|region|ccas|institution|ecole|hopital|prefecture|tribunal)\b/i;
const COPROPRIETE_PATTERN = /\b(copropri|syndic)/i;

/** Devine le type de client à partir du nom. */
export function inferClientKind(name: string): ClientKind {
  const normalized = normalizeHeader(name);
  if (INSTITUTION_PATTERN.test(normalized)) return 'institution';
  if (COPROPRIETE_PATTERN.test(normalized)) return 'copropriete';
  if (COMPANY_PATTERN.test(normalized)) return 'entreprise';
  return 'particulier';
}

export function parseIntOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number.parseInt(String(value).replace(/\s/g, ''), 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
