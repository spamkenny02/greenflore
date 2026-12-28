import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildIcs,
  escapeIcsText,
  foldIcsLine,
  googleCalendarUrl,
} from '../src/services/calendar-service.js';
import type { Intervention } from '../src/types.js';

function makeIntervention(overrides: Partial<Intervention> = {}): Intervention {
  return {
    id: 42,
    client_id: 1,
    template_id: 2,
    title: 'Entretien chaudière',
    scheduled_at: '2026-03-04T09:30:00.000Z',
    duration_min: 90,
    status: 'planned',
    address: '12 rue des Ateliers, 75000 Paris',
    notes: 'Prévoir un filtre',
    checklist: [
      { label: 'Couper l’alimentation', done: false },
      { label: 'Contrôler le filtre', done: true },
    ],
    custom_fields: {},
    phase: 'premier',
    arrival_time: null,
    departure_time: null,
    workers: null,
    description: null,
    observations: null,
    done_at: null,
    done_on: null,
    responsible_name: null,
    responsible_signature: null,
    client_signature: null,
    assigned_employee_id: null,
    assigned_employee_name: null,
    objective: null,
    billing_status: 'none',
    sent_at: null,
    created_at: '2026-02-01T10:00:00.000Z',
    updated_at: '2026-02-01T10:00:00.000Z',
    client_name: 'Marie Dupont',
    client_company: 'Atelier Dupont',
    ...overrides,
  };
}

test('échappe les caractères réservés iCalendar', () => {
  assert.equal(escapeIcsText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
});

test('plie les lignes longues sans casser les accents', () => {
  const line = `DESCRIPTION:${'é'.repeat(120)}`;
  const folded = foldIcsLine(line);
  const physical = folded.split('\r\n');
  assert.ok(physical.length > 1);
  for (const part of physical) {
    assert.ok(Buffer.byteLength(part, 'utf8') <= 75);
  }
  assert.equal(physical.map((part, index) => (index === 0 ? part : part.slice(1))).join(''), line);
});

test('génère un VEVENT complet en UTC avec CRLF', () => {
  const ics = buildIcs([makeIntervention()], {
    uidDomain: 'example.test',
    calendarName: 'Planning test',
    timezone: 'Europe/Paris',
    now: '2026-02-10T08:00:00.000Z',
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.match(ics, /UID:intervention-42@example\.test/);
  assert.match(ics, /DTSTART:20260304T093000Z/);
  assert.match(ics, /DTEND:20260304T110000Z/);
  assert.match(ics, /DTSTAMP:20260210T080000Z/);
  assert.match(ics, /STATUS:CONFIRMED/);
  assert.match(ics, /LOCATION:12 rue des Ateliers\\, 75000 Paris/);
  // Aucun saut de ligne nu : tout \n doit être précédé de \r.
  assert.equal(ics.replace(/\r\n/g, '').includes('\n'), false);
});

test('marque une intervention annulée comme CANCELLED', () => {
  const ics = buildIcs([makeIntervention({ status: 'cancelled' })], {
    uidDomain: 'example.test',
    calendarName: 'Planning test',
    timezone: 'Europe/Paris',
  });
  assert.match(ics, /STATUS:CANCELLED/);
});

test('construit un lien Google Agenda prérempli', () => {
  const url = new URL(googleCalendarUrl(makeIntervention()));
  assert.equal(url.origin, 'https://calendar.google.com');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.equal(url.searchParams.get('text'), 'Entretien chaudière');
  assert.equal(url.searchParams.get('dates'), '20260304T093000Z/20260304T110000Z');
  assert.equal(url.searchParams.get('location'), '12 rue des Ateliers, 75000 Paris');
  assert.match(url.searchParams.get('details') ?? '', /Marie Dupont/);
});
