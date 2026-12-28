import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { ClientContactRepository } from '../src/repositories/client-contact-repository.js';
import { ClientRepository } from '../src/repositories/client-repository.js';
import { InterventionRepository } from '../src/repositories/intervention-repository.js';
import { ClientMergeService } from '../src/services/client-merge-service.js';
import { makeClientInput, makeInterventionInput } from './helpers.js';

test('fusionne plusieurs clients en une seule fois', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const merge = new ClientMergeService(db, clients, contacts);

  const base = {
    company: null,
    kind: 'particulier' as const,
    phone: null,
    contactName: null,
    contactRole: null,
    contactAddress: null,
  };

  const keeper = clients.create(
    makeClientInput({ ...base, name: 'GARDÉ', city: null, email: null }),
  );
  const first = clients.create(
    makeClientInput({ ...base, name: 'DOUBLON 1', city: 'Paris', email: null }),
  );
  const second = clients.create(
    makeClientInput({ ...base, name: 'DOUBLON 2', city: 'Lyon', email: 'd2@test.fr' }),
  );

  contacts.create(first.id, {
    name: 'Contact 1',
    role: 'Client',
    address: 'Sur place',
    phone: null,
    email: 'c1@test.fr',
  });
  contacts.create(second.id, {
    name: 'Contact 2',
    role: 'Client',
    address: 'Sur place',
    phone: null,
    email: 'c2@test.fr',
  });

  const result = merge.mergeMany(keeper.id, [first.id, second.id]);
  assert.ok(result);
  assert.equal(result.mergedNames.length, 2);
  assert.equal(result.movedContacts, 2);

  const merged = clients.get(keeper.id);
  assert.equal(merged?.city, 'Paris');
  assert.equal(merged?.email, 'd2@test.fr');
  assert.equal(clients.get(first.id), null);
  assert.equal(clients.get(second.id), null);
  assert.deepEqual(
    contacts
      .listByClient(keeper.id)
      .map((contact) => contact.name)
      .sort(),
    ['Contact 1', 'Contact 2'],
  );

  db.close();
});

test('fusionne deux clients en déplaçant contacts et interventions', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const interventions = new InterventionRepository(db);
  const merge = new ClientMergeService(db, clients, contacts);

  const keeper = clients.create(
    makeClientInput({
      name: 'VIGNAUD',
      displayName: 'VIGNEAU',
      company: null,
      kind: 'particulier',
      city: null,
      email: null,
      phone: null,
      contactName: null,
      contactRole: null,
      contactAddress: null,
      monthlyAmountCents: null,
    }),
  );

  const duplicate = clients.create(
    makeClientInput({
      name: 'VIGNAUD bis',
      displayName: 'VIGNEAU',
      company: null,
      kind: 'particulier',
      city: 'MONTFERMEIL',
      email: 'vignaud@test.fr',
      phone: '0102030405',
      contactName: 'Mme VIGNAUD',
      contactRole: 'Cliente',
      contactAddress: 'Sur place',
      monthlyAmountCents: 14900,
    }),
  );

  contacts.create(keeper.id, {
    name: 'M. SECOND',
    role: 'Voisin',
    address: 'Ailleurs',
    phone: null,
    email: 'second@test.fr',
  });
  contacts.create(duplicate.id, {
    name: 'M. SECOND',
    role: 'Voisin',
    address: 'Ailleurs',
    phone: null,
    email: 'second@test.fr',
  });
  contacts.create(duplicate.id, {
    name: 'Mme TROIS',
    role: 'Épouse',
    address: 'Sur place',
    phone: '0700000000',
    email: null,
  });

  const intervention = interventions.create(makeInterventionInput(duplicate.id));

  const result = merge.merge(keeper.id, duplicate.id);
  assert.ok(result);
  assert.equal(result.duplicateName, 'VIGNAUD bis');
  assert.equal(result.movedInterventions, 1);
  assert.equal(result.movedContacts, 1);

  const merged = clients.get(keeper.id);
  assert.equal(merged?.city, 'MONTFERMEIL');
  assert.equal(merged?.monthly_amount_cents, 14900);
  assert.equal(merged?.email, 'vignaud@test.fr');
  assert.equal(merged?.contact_name, 'Mme VIGNAUD');
  assert.equal(clients.get(duplicate.id), null);
  assert.equal(interventions.get(intervention.id)?.client_id, keeper.id);

  assert.deepEqual(
    contacts
      .listByClient(keeper.id)
      .map((contact) => contact.name)
      .sort(),
    ['M. SECOND', 'Mme TROIS'],
  );

  db.close();
});
