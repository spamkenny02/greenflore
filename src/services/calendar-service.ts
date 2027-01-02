import type { AppConfig } from '../config.js';
import type { Intervention } from '../types.js';
import { addMinutes, icsStamp } from '../util/dates.js';
import { slugify } from '../util/text.js';

/** Échappement texte iCalendar (RFC 5545). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Pliage des lignes à 75 octets max : les lignes suivantes commencent
 * par un espace, sans couper un caractère UTF-8 au milieu.
 */
export function foldIcsLine(line: string): string {
  const MAX = 75;
  const output: string[] = [];
  let current = '';
  let currentBytes = 0;
  let firstLine = true;

  for (const char of line) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    const budget = firstLine ? MAX : MAX - 1;
    if (currentBytes + charBytes > budget) {
      output.push(firstLine ? current : ` ${current}`);
      firstLine = false;
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += charBytes;
  }

  output.push(firstLine ? current : ` ${current}`);
  return output.join('\r\n');
}

function eventDescription(item: Intervention): string {
  const parts: string[] = [`Client : ${item.client_name}`];
  if (item.client_company) parts.push(`Société : ${item.client_company}`);
  if (item.notes) parts.push('', item.notes);
  if (item.checklist.length > 0) {
    parts.push('', 'Checklist :');
    for (const entry of item.checklist) {
      parts.push(`- [${entry.done ? 'x' : ' '}] ${entry.label}`);
    }
  }
  return parts.join('\n');
}

export interface IcsOptions {
  uidDomain: string;
  calendarName: string;
  timezone: string;
  now?: string;
}

/** Construit un fichier iCalendar complet à partir d'interventions. */
export function buildIcs(interventions: Intervention[], options: IcsOptions): string {
  const stamp = icsStamp(options.now ?? new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Greenflore//Interventions//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(options.calendarName)}`,
    `X-WR-TIMEZONE:${options.timezone}`,
  ];

  for (const item of interventions) {
    const start = icsStamp(item.scheduled_at);
    const end = icsStamp(addMinutes(item.scheduled_at, item.duration_min));
    if (!start || !end) continue;

    lines.push(
      'BEGIN:VEVENT',
      `UID:intervention-${item.id}@${options.uidDomain}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeIcsText(item.title)}`,
      `DESCRIPTION:${escapeIcsText(eventDescription(item))}`,
      ...(item.address ? [`LOCATION:${escapeIcsText(item.address)}`] : []),
      `STATUS:${item.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** Lien d'abonnement Google Agenda au flux ICS d'un collaborateur (synchronisation continue). */
export function googleCalendarSubscriptionUrl(
  calendarId: string,
  feedUrl: string,
): string {
  const params = new URLSearchParams({ cid: calendarId, ctz: 'Europe/Paris' });
  return `https://calendar.google.com/calendar/u/0/r/settings/addbyurl?${params.toString()}&title=${encodeURIComponent('Greenflore · ' + calendarId)}&url=${encodeURIComponent(feedUrl)}`;
}

/** Lien « Ajouter à Google Agenda » prérempli (sans OAuth). */
export function googleCalendarUrl(item: Intervention): string {
  const start = icsStamp(item.scheduled_at);
  const end = icsStamp(addMinutes(item.scheduled_at, item.duration_min));
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title,
    dates: `${start}/${end}`,
    details: eventDescription(item),
    location: item.address ?? '',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export class CalendarService {
  constructor(private readonly config: AppConfig) {}

  toIcs(interventions: Intervention[]): string {
    return buildIcs(interventions, {
      uidDomain: this.config.calendarUidDomain,
      calendarName: `${this.config.appName} · Interventions`,
      timezone: this.config.timezone,
    });
  }

  googleUrl(item: Intervention): string {
    return googleCalendarUrl(item);
  }

  fileName(suffix = 'planning'): string {
    return `${slugify(this.config.appName)}-${suffix}-${new Date().toISOString().slice(0, 10)}.ics`;
  }
}
