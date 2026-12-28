import { DateTime } from 'luxon';

export const FR_LOCALE = 'fr-FR';

// Libellés codés en dur : le rendu reste français même sur une image
// Alpine dont ICU ne contient que les données anglaises.
const FR_MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export const FR_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const FR_WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const FR_WEEKDAYS_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export function nowIso(): string {
  return new Date().toISOString();
}

export function isPast(iso: string | null | undefined, now: Date = new Date()): boolean {
  if (!iso) return false;
  const time = Date.parse(iso);
  return Number.isFinite(time) && time <= now.getTime();
}

const INPUT_FORMATS = [
  "yyyy-LL-dd'T'HH:mm",
  "yyyy-LL-dd'T'HH:mm:ss",
  'yyyy-LL-dd HH:mm',
  'dd/LL/yyyy HH:mm',
  'dd/LL/yyyy',
];

/**
 * Convertit une saisie locale (datetime-local, ISO, date française) en ISO UTC.
 * Retourne null si la date est invalide.
 */
export function parseDateTimeInput(value: string, zone: string): string | null {
  const raw = value?.trim();
  if (!raw) return null;

  const hasExplicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  if (hasExplicitZone) {
    const dt = DateTime.fromISO(raw, { setZone: true });
    return dt.isValid ? dt.toUTC().toISO() : null;
  }

  for (const format of INPUT_FORMATS) {
    const dt = DateTime.fromFormat(raw, format, { zone });
    if (dt.isValid) return dt.toUTC().toISO();
  }
  return null;
}

function local(iso: string | null | undefined, zone: string): DateTime | null {
  if (!iso) return null;
  const dt = DateTime.fromISO(iso, { setZone: true }).setZone(zone).setLocale(FR_LOCALE);
  return dt.isValid ? dt : null;
}

export function formatDateTime(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  if (!dt) return '—';
  const month = FR_MONTHS_SHORT[dt.month - 1] ?? '';
  return `${dt.toFormat('dd')} ${month} ${dt.toFormat('yyyy')} à ${dt.toFormat('HH:mm')}`;
}

export function formatDateShort(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  return dt ? dt.toFormat('dd/LL/yyyy') : '—';
}

export function formatDate(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  if (!dt) return '—';
  return `${FR_WEEKDAYS[dt.weekday - 1] ?? ''} ${dt.day} ${FR_MONTHS[dt.month - 1] ?? ''} ${dt.year}`;
}

export function formatDayHeading(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  if (!dt) return '—';
  return `${FR_WEEKDAYS[dt.weekday - 1] ?? ''} ${dt.day} ${FR_MONTHS[dt.month - 1] ?? ''}`;
}

export function formatTime(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  return dt ? dt.toFormat('HH:mm') : '—';
}

export function dayKey(iso: string, zone: string): string {
  const dt = local(iso, zone);
  return dt ? dt.toFormat('yyyy-LL-dd') : iso.slice(0, 10);
}

/** Valeur pour un input datetime-local, exprimée dans le fuseau du site. */
export function toDateTimeInput(iso: string | null | undefined, zone: string): string {
  const dt = local(iso, zone);
  return dt ? dt.toFormat("yyyy-LL-dd'T'HH:mm") : '';
}

export function addMinutes(iso: string, minutes: number): string {
  const dt = DateTime.fromISO(iso, { setZone: true });
  return dt.isValid ? dt.plus({ minutes }).toUTC().toISO()! : iso;
}

/** Horodatage compact UTC utilisé par les fichiers iCalendar. */
export function icsStamp(iso: string): string {
  const dt = DateTime.fromISO(iso, { setZone: true }).toUTC();
  return dt.isValid ? dt.toFormat("yyyyLLdd'T'HHmmss'Z'") : '';
}

export interface MonthRange {
  key: string;
  from: string;
  to: string;
  label: string;
  prev: string;
  next: string;
}

/** Bornes UTC d'un mois local (clé `AAAA-MM`) pour filtrer le planning. */
export function monthRange(month: string | undefined, zone: string): MonthRange {
  const fallback = DateTime.now().setZone(zone);
  const parsed = month ? DateTime.fromFormat(month, 'yyyy-LL', { zone }) : fallback;
  const dt = parsed.isValid ? parsed : fallback;
  const start = dt.startOf('month');
  const end = start.plus({ months: 1 });

  return {
    key: start.toFormat('yyyy-LL'),
    from: start.toUTC().toISO()!,
    to: end.toUTC().toISO()!,
    label: `${FR_MONTHS[start.month - 1] ?? ''} ${start.year}`,
    prev: start.minus({ months: 1 }).toFormat('yyyy-LL'),
    next: start.plus({ months: 1 }).toFormat('yyyy-LL'),
  };
}

export function humanDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest}`;
}

/** Minutes depuis minuit, dans le fuseau demandé. */
export function minutesOfDay(iso: string, zone: string): number {
  const dt = local(iso, zone);
  return dt ? dt.hour * 60 + dt.minute : 0;
}

export function formatMinutesAsTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/** Bornes UTC d'une journée locale (`AAAA-MM-JJ`). */
export function dayBounds(day: string, zone: string): { from: string; to: string } {
  const start = DateTime.fromISO(day, { zone }).startOf('day');
  const end = start.plus({ days: 1 });
  return { from: start.toUTC().toISO()!, to: end.toUTC().toISO()! };
}

/** Bornes UTC d'une plage de dates (fin incluse), par exemple des vacances. */
export function dateRangeBounds(
  startDay: string,
  endDay: string,
  zone: string,
): { from: string; to: string } | null {
  const start = DateTime.fromISO(startDay, { zone }).startOf('day');
  const end = DateTime.fromISO(endDay, { zone }).startOf('day').plus({ days: 1 });
  if (!start.isValid || !end.isValid || end.toMillis() <= start.toMillis()) return null;
  return { from: start.toUTC().toISO()!, to: end.toUTC().toISO()! };
}

export interface WeekDayInfo {
  key: string;
  weekdayShort: string;
  weekdayLong: string;
  dayNumber: number;
  isToday: boolean;
}

export interface WeekRange {
  key: string;
  from: string;
  to: string;
  label: string;
  prev: string;
  next: string;
  days: WeekDayInfo[];
}

/** Semaine ISO (lundi → dimanche) contenant la date `AAAA-MM-JJ` donnée. */
export function weekRange(week: string | undefined, zone: string): WeekRange {
  const fallback = DateTime.now().setZone(zone).startOf('day');
  const parsed = week ? DateTime.fromISO(week, { zone }) : fallback;
  const base = parsed.isValid ? parsed.startOf('day') : fallback;
  const monday = base.minus({ days: base.weekday - 1 });
  const todayKey = DateTime.now().setZone(zone).toFormat('yyyy-LL-dd');

  const days: WeekDayInfo[] = [];
  for (let index = 0; index < 7; index += 1) {
    const day = monday.plus({ days: index });
    const key = day.toFormat('yyyy-LL-dd');
    days.push({
      key,
      weekdayShort: FR_WEEKDAYS_SHORT[index] ?? '',
      weekdayLong: FR_WEEKDAYS[index] ?? '',
      dayNumber: day.day,
      isToday: key === todayKey,
    });
  }

  const end = monday.plus({ days: 7 });
  const last = end.minus({ days: 1 });
  const startMonth = FR_MONTHS_SHORT[monday.month - 1] ?? '';
  const endMonth = FR_MONTHS_SHORT[last.month - 1] ?? '';
  const label =
    startMonth === endMonth
      ? `Semaine du ${monday.day} au ${last.day} ${startMonth} ${monday.year}`
      : `Semaine du ${monday.day} ${startMonth} au ${last.day} ${endMonth} ${monday.year}`;

  return {
    key: monday.toFormat('yyyy-LL-dd'),
    from: monday.toUTC().toISO()!,
    to: end.toUTC().toISO()!,
    label,
    prev: monday.minus({ weeks: 1 }).toFormat('yyyy-LL-dd'),
    next: monday.plus({ weeks: 1 }).toFormat('yyyy-LL-dd'),
    days,
  };
}

/** Distance humaine : « dans 3 jours », « il y a 2 heures ». */
export function relativeFromNow(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—';
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return '—';

  const diffMs = target - now.getTime();
  const abs = Math.abs(diffMs);
  if (abs < 45_000) return "à l'instant";

  const units: Array<{ ms: number; singular: string; plural: string }> = [
    { ms: 365 * 24 * 3600 * 1000, singular: 'an', plural: 'ans' },
    { ms: 30 * 24 * 3600 * 1000, singular: 'mois', plural: 'mois' },
    { ms: 7 * 24 * 3600 * 1000, singular: 'semaine', plural: 'semaines' },
    { ms: 24 * 3600 * 1000, singular: 'jour', plural: 'jours' },
    { ms: 3600 * 1000, singular: 'heure', plural: 'heures' },
    { ms: 60 * 1000, singular: 'minute', plural: 'minutes' },
  ];

  const prefix = diffMs > 0 ? 'dans' : 'il y a';
  for (let index = 0; index < units.length; index += 1) {
    const unit = units[index]!;
    if (abs >= unit.ms || index === units.length - 1) {
      const value = Math.max(1, Math.round(abs / unit.ms));
      return `${prefix} ${value} ${value > 1 ? unit.plural : unit.singular}`;
    }
  }
  return "à l'instant";
}
