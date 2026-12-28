import type { Request } from 'express';

export function parseId(raw: unknown): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const id = Number.parseInt(String(value), 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Normalise une liste d'identifiants (champ répété ou unique). */
export function parseIds(raw: unknown): number[] {
  const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return [
    ...new Set(
      values.map((value) => parseId(value)).filter((id): id is number => id !== null),
    ),
  ];
}

export function actor(req: Request): string {
  return `web:${req.ip ?? 'admin'}`;
}

export function queryText(req: Request, key: string): string {
  const value = req.query[key];
  return typeof value === 'string' ? value.trim() : '';
}
