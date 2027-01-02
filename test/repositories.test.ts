import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { ClientContactRepository } from '../src/repositories/client-contact-repository.js';
import { ClientRepository } from '../src/repositories/client-repository.js';
import { EmployeeRepository } from '../src/repositories/employee-repository.js';
import { InterventionRepository } from '../src/repositories/intervention-repository.js';
import { parseChecklist } from '../src/util/checklist.js';
import { makeClientInput, makeInterventionInput } from './helpers.js';

test('cycle de vie client · fiche · intervention', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const interventions = new InterventionRepository(db);

  const client = clients.create(makeClientInput());
  assert.equal(clients.count(), 1);
  assert.equal(clients.list('acme').length, 1);
  assert.equal(clients.list('introuvable').length, 0);
  assert.equal(client.kind, 'entreprise');
  assert.equal(client.monthly_amount_cents, 14900);
  assert.equal(client.city, 'Paris');

  const intervention = interventions.create({
    clientId: client.id,
    templateId: null,
    title: 'Visite ACME',
    scheduledAt: '2026-03-04T09:00:00.000Z',
    durationMin: 60,
    address: null,
    notes: 'Note de test',
    checklist: [{ label: 'Étape 1', done: false }],
    customFields: { portail: true, code: '1234' },
    phase: 'suite',
    arrivalTime: '09:00',
    departureTime: '10:30',
    workers: 'Julien',
    description: 'Description test',
    observations: 'Observation test',
    doneAt: 'VILLEMOMBLE',
    doneOn: '2026-03-04',
    responsibleName: 'Julien',
    responsibleSignature: 'data:image/png;base64,iVBORw0KGgo=',
    clientSignature: null,
    assignedEmployeeId: null,
    objective: 'Taille de haie',
  });

  const loaded = interventions.get(intervention.id);
  assert.equal(loaded?.client_name, 'ACME');
  assert.equal(loaded?.phase, 'suite');
  assert.equal(loaded?.arrival_time, '09:00');
  assert.equal(loaded?.responsible_signature, 'data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(loaded?.custom_fields, { portail: true, code: '1234' });

  assert.equal(
    interventions.list({
      from: '2026-03-01T00:00:00.000Z',
      to: '2026-04-01T00:00:00.000Z',
    }).length,
    1,
  );
  assert.equal(
    interventions.list({
      from: '2026-04-01T00:00:00.000Z',
      to: '2026-05-01T00:00:00.000Z',
    }).length,
    0,
  );

  const toggled = interventions.toggleChecklist(intervention.id, 0);
  assert.equal(toggled?.checklist[0]?.done, true);

  const moved = interventions.reschedule(intervention.id, '2026-03-05T10:00:00.000Z');
  assert.equal(moved?.scheduled_at, '2026-03-05T10:00:00.000Z');
  const resized = interventions.resize(intervention.id, 90);
  assert.equal(resized?.duration_min, 90);

  const counts = interventions.counts();
  assert.equal(counts.total, 1);
  assert.equal(counts.planned, 1);

  const contact = contacts.create(client.id, {
    name: 'M. ACME',
    role: 'Époux',
    address: 'Sur place',
    phone: null,
    email: 'acme@test.fr',
  });
  assert.equal(contacts.listByClient(client.id).length, 1);
  assert.equal(contacts.listAll().length, 1);
  assert.equal(contacts.get(contact.id)?.name, 'M. ACME');
  assert.equal(contacts.listByClientIds([client.id]).length, 1);
  assert.equal(contacts.listByClientIds([]).length, 0);
  assert.equal(clients.get(client.id)?.contact_count, 1);
  contacts.delete(contact.id);
  assert.equal(contacts.listByClient(client.id).length, 0);

  clients.delete(client.id);
  assert.equal(interventions.get(intervention.id), null, 'les interventions suivent le client');
  db.close();
});

test('la checklist tolère les anciens formats', () => {
  assert.deepEqual(parseChecklist('["Premier point"," Deuxième "]'), [
    { label: 'Premier point', done: false },
    { label: 'Deuxième', done: false },
  ]);
  assert.deepEqual(parseChecklist('[{"label":"Fait","done":true}]'), [
    { label: 'Fait', done: true },
  ]);
  assert.deepEqual(parseChecklist('pas du json'), []);
});

test('gère les collaborateurs et leur dossier', () => {
  const db = openDatabase(':memory:');
  const employees = new EmployeeRepository(db);

  const julien = employees.create({
    firstName: 'Julien',
    lastName: 'Martin',
    tone: 2,
    active: true,
    licenseCategories: ['B', 'BE'],
    licenseNumber: '123456',
    emailPro: 'julien@greenflore.fr',
    emailPersonal: null,
    function: 'chef_equipe',
    functionOther: null,
    managerId: null,
    userId: null,
    showOnReport: true,
    canSchedule: true,
    canFillReport: true,
    canSendClientEmail: false,
    canDrive: true,
  });
  const karim = employees.create({
    firstName: 'Karim',
    lastName: 'Petit',
    tone: 14,
    active: false,
    licenseCategories: [],
    licenseNumber: null,
    emailPro: null,
    emailPersonal: null,
    function: 'apprenti',
    functionOther: null,
    managerId: julien.id,
    userId: null,
    showOnReport: true,
    canSchedule: false,
    canFillReport: true,
    canSendClientEmail: false,
    canDrive: false,
  });

  assert.equal(employees.count(), 2);
  assert.equal(employees.active().length, 1);
  assert.equal(employees.get(julien.id)?.name, 'Julien Martin');
  assert.equal(employees.get(julien.id)?.tone, 2);
  assert.deepEqual(employees.get(julien.id)?.license_categories, ['B', 'BE']);
  assert.equal(employees.get(julien.id)?.can_drive, true);
  assert.equal(employees.get(karim.id)?.manager_name, 'Julien Martin');
  assert.equal(employees.get(karim.id)?.tone, 14);
  assert.equal(employees.get(julien.id)?.photo, null);
  employees.updatePhoto(julien.id, 'abcdef0123456789abcdef0123456789.jpg');
  assert.equal(employees.get(julien.id)?.photo, 'abcdef0123456789abcdef0123456789.jpg');
  employees.updatePhoto(julien.id, null);
  assert.equal(employees.get(julien.id)?.photo, null);

  assert.throws(() =>
    employees.create({
      firstName: 'julien',
      lastName: 'Martin',
      tone: 0,
      active: true,
      licenseCategories: [],
      licenseNumber: null,
    emailPro: null,
    emailPersonal: null,
      function: 'ouvrier',
      functionOther: null,
      managerId: null,
    userId: null,
    showOnReport: true,
      canSchedule: false,
      canFillReport: true,
      canSendClientEmail: false,
      canDrive: false,
    }),
  );

  employees.update(karim.id, {
    firstName: 'Karim',
    lastName: 'Petit',
    tone: 1,
    active: true,
    licenseCategories: ['B'],
    licenseNumber: '987654',
    emailPro: null,
    emailPersonal: 'karim@example.fr',
    function: 'ouvrier',
    functionOther: null,
    managerId: julien.id,
    userId: null,
    showOnReport: true,
    canSchedule: true,
    canFillReport: true,
    canSendClientEmail: true,
    canDrive: true,
  });
  assert.equal(employees.active().length, 2);
  assert.equal(employees.get(karim.id)?.tone, 1);
  assert.equal(employees.get(karim.id)?.can_schedule, true);

  employees.delete(julien.id);
  assert.equal(employees.count(), 1);
  assert.equal(employees.get(karim.id)?.manager_id, null);
  db.close();
});

test('supprime une sélection de clients', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);

  const first = clients.create(makeClientInput({ name: 'Premier' }));
  const second = clients.create(makeClientInput({ name: 'Second' }));
  const third = clients.create(makeClientInput({ name: 'Troisième' }));

  assert.equal(clients.deleteMany([first.id, third.id, first.id]), 2);
  assert.equal(clients.count(), 1);
  assert.equal(clients.get(second.id)?.name, 'Second');

  db.close();
});

test('supprime tous les clients en cascade', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const interventions = new InterventionRepository(db);

  const first = clients.create(makeClientInput({ name: 'Premier' }));
  clients.create(makeClientInput({ name: 'Second' }));
  contacts.create(first.id, {
    name: 'Contact',
    role: 'Client',
    address: 'Sur place',
    phone: null,
    email: null,
  });
  interventions.create(makeInterventionInput(first.id));

  assert.equal(clients.count(), 2);
  assert.equal(clients.deleteAll(), 2);
  assert.equal(clients.count(), 0);
  assert.equal(contacts.count(), 0);
  assert.equal(interventions.counts().total, 0);

  db.close();
});
