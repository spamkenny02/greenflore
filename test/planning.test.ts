import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildWeekPlanning,
  layoutEvents,
  toneForEmployee,
} from '../src/services/planning-service.js';
import { weekRange } from '../src/util/dates.js';
import { makeIntervention } from './helpers.js';

const ZONE = 'Europe/Paris';

test('semaine ISO du lundi au dimanche', () => {
  const week = weekRange('2026-10-28', ZONE);
  assert.equal(week.key, '2026-10-26');
  assert.equal(week.days.length, 7);
  assert.equal(week.days[0]?.key, '2026-10-26');
  assert.equal(week.days[6]?.key, '2026-11-01');
  assert.equal(week.prev, '2026-10-19');
  assert.equal(week.next, '2026-11-02');
  assert.match(week.label, /26/);
});

test('répartit en colonnes les interventions qui se chevauchent', () => {
  const events = layoutEvents(
    [
      makeIntervention({ id: 1, scheduled_at: '2026-10-26T09:00:00+01:00', duration_min: 120 }),
      makeIntervention({ id: 2, scheduled_at: '2026-10-26T09:30:00+01:00', duration_min: 60 }),
      makeIntervention({ id: 3, scheduled_at: '2026-10-26T10:00:00+01:00', duration_min: 30 }),
    ],
    ZONE,
  );

  assert.equal(events.length, 3);
  assert.equal(events[0]?.columns, 3);
  assert.deepEqual(
    events.map((event) => event.column).sort(),
    [0, 1, 2],
  );
});

test('deux rendez-vous qui ne se chevauchent pas gardent une colonne', () => {
  const events = layoutEvents(
    [
      makeIntervention({ id: 1, scheduled_at: '2026-10-26T09:00:00+01:00', duration_min: 60 }),
      makeIntervention({ id: 2, scheduled_at: '2026-10-26T10:00:00+01:00', duration_min: 60 }),
    ],
    ZONE,
  );
  assert.deepEqual(
    events.map((event) => event.columns),
    [1, 1],
  );
});

test('couleur stable par intervenant et bornes horaires', () => {
  assert.equal(toneForEmployee('Julien'), toneForEmployee('Julien'));
  assert.equal(toneForEmployee(null), -1);
  assert.equal(toneForEmployee('julien', [{ name: 'Julien', tone: 4 }]), 4);
  const tone = toneForEmployee('Julien');
  assert.ok(tone >= 0 && tone < 20);

  const week = weekRange('2026-10-26', ZONE);
  const planning = buildWeekPlanning(
    [
      makeIntervention({
        id: 1,
        workers: 'Julien',
        scheduled_at: '2026-10-26T06:30:00+01:00',
        duration_min: 60,
      }),
      makeIntervention({
        id: 2,
        workers: 'Karim',
        scheduled_at: '2026-10-26T20:00:00+01:00',
        duration_min: 60,
      }),
    ],
    week,
    ZONE,
  );

  assert.equal(planning.days[0]?.events.length, 2);
  assert.equal(planning.startHour, 6);
  assert.equal(planning.endHour, 21);
  assert.equal(planning.totalEvents, 2);
  assert.ok(planning.legend.length >= 1);
});
