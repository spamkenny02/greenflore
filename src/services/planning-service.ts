import type { Intervention } from '../types.js';
import { normalizeHeader } from '../util/data.js';
import {
  addMinutes,
  dayKey,
  formatTime,
  minutesOfDay,
  type WeekDayInfo,
  type WeekRange,
} from '../util/dates.js';

const TONE_COUNT = 20;

/** Premier nom d'intervenant, utilisé pour la couleur de la carte. */
export function employeeName(workers: string | null): string | null {
  const first = workers?.split(/[,;/]/)[0]?.trim();
  return first || null;
}

export interface EmployeeTone {
  name: string;
  tone: number;
}

/**
 * Couleur d'un intervenant : celle configurée dans Administration si elle
 * existe, sinon une couleur stable dérivée du nom (0-5), ou -1 si vide.
 */
export function toneForEmployee(
  name: string | null,
  employees: EmployeeTone[] = [],
): number {
  if (!name) return -1;

  const normalized = normalizeHeader(name);
  const match = employees.find(
    (employee) => normalizeHeader(employee.name) === normalized,
  );
  if (match && match.tone >= 0 && match.tone < TONE_COUNT) return match.tone;

  const plain = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  let hash = 0;
  for (const char of plain) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % TONE_COUNT;
}

export interface PositionedEvent {
  item: Intervention;
  startMinutes: number;
  endMinutes: number;
  column: number;
  columns: number;
  tone: number;
  employee: string | null;
  timeLabel: string;
}

export interface WeekDay extends WeekDayInfo {
  events: PositionedEvent[];
}

export interface WeekPlanning {
  days: WeekDay[];
  startHour: number;
  endHour: number;
  legend: Array<{ tone: number; names: string[] }>;
  totalEvents: number;
}

/**
 * Répartit les interventions d'une journée en colonnes pour que les
 * rendez-vous qui se chevauchent restent lisibles côte à côte.
 */
export function layoutEvents(
  items: Intervention[],
  zone: string,
  employees: EmployeeTone[] = [],
): PositionedEvent[] {
  const events: PositionedEvent[] = items
    .map((item) => {
      const startMinutes = minutesOfDay(item.scheduled_at, zone);
      const endMinutes = Math.min(
        24 * 60,
        startMinutes + Math.max(15, item.duration_min),
      );
      const employee = item.assigned_employee_name ?? employeeName(item.workers);
      return {
        item,
        startMinutes,
        endMinutes,
        column: 0,
        columns: 1,
        tone: toneForEmployee(employee, employees),
        employee,
        timeLabel: `${formatTime(item.scheduled_at, zone)} – ${formatTime(
          addMinutes(item.scheduled_at, item.duration_min),
          zone,
        )}`,
      };
    })
    .sort(
      (a, b) =>
        a.startMinutes - b.startMinutes ||
        a.endMinutes - b.endMinutes ||
        a.item.id - b.item.id,
    );

  let cluster: PositionedEvent[] = [];
  let clusterEnd = -1;
  let columnEnds: number[] = [];

  const flush = () => {
    if (cluster.length === 0) return;
    const columns = Math.max(...cluster.map((event) => event.column)) + 1;
    for (const event of cluster) event.columns = columns;
    cluster = [];
    columnEnds = [];
    clusterEnd = -1;
  };

  for (const event of events) {
    if (cluster.length > 0 && event.startMinutes >= clusterEnd) flush();

    let column = columnEnds.findIndex((end) => end <= event.startMinutes);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(event.endMinutes);
    } else {
      columnEnds[column] = event.endMinutes;
    }

    event.column = column;
    cluster.push(event);
    clusterEnd = Math.max(clusterEnd, event.endMinutes);
  }
  flush();

  return events;
}

export function buildWeekPlanning(
  items: Intervention[],
  week: WeekRange,
  zone: string,
  employees: EmployeeTone[] = [],
): WeekPlanning {
  const byDay = new Map<string, Intervention[]>();
  for (const item of items) {
    const key = dayKey(item.scheduled_at, zone);
    const list = byDay.get(key) ?? [];
    list.push(item);
    byDay.set(key, list);
  }

  const days: WeekDay[] = week.days.map((day) => ({
    ...day,
    events: layoutEvents(byDay.get(day.key) ?? [], zone, employees),
  }));

  let startHour = 6;
  let endHour = 21;
  for (const day of days) {
    for (const event of day.events) {
      startHour = Math.min(startHour, Math.floor(event.startMinutes / 60));
      endHour = Math.max(endHour, Math.ceil(event.endMinutes / 60));
    }
  }
  startHour = Math.max(0, startHour);
  endHour = Math.min(24, Math.max(endHour, startHour + 4));

  const legendMap = new Map<number, string[]>();
  for (const day of days) {
    for (const event of day.events) {
      if (!event.employee || event.tone < 0) continue;
      const names = legendMap.get(event.tone) ?? [];
      if (!names.includes(event.employee)) names.push(event.employee);
      legendMap.set(event.tone, names);
    }
  }

  return {
    days,
    startHour,
    endHour,
    legend: [...legendMap.entries()]
      .map(([tone, names]) => ({ tone, names }))
      .sort((a, b) => a.tone - b.tone),
    totalEvents: days.reduce((total, day) => total + day.events.length, 0),
  };
}
