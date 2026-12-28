import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { ClientContactRepository } from '../src/repositories/client-contact-repository.js';
import { ClientRepository } from '../src/repositories/client-repository.js';
import { ClientContactService } from '../src/services/client-contact-service.js';
import { makeClientInput } from './helpers.js';

test('promeut un contact secondaire en contact principal', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const service = new ClientContactService(db, clients, contacts);

  const client = clients.create(
    makeClientInput({
      name: 'Client Test',
      contactName: 'Ancien Principal',
      contactRole: 'Client',
      contactAddress: 'Sur place',
      phone: '0101010101',
      email: 'ancien@test.fr',
    }),
  );
  const secondary = contacts.create(client.id, {
    name: 'Nouveau Principal',
    role: 'Épouse',
    address: 'Ailleurs',
    phone: '0202020202',
    email: 'nouveau@test.fr',
  });

  const updated = service.promoteToPrimary(client.id, secondary.id);
  assert.equal(updated?.contact_name, 'Nouveau Principal');
  assert.equal(updated?.contact_role, 'Épouse');
  assert.equal(updated?.phone, '0202020202');
  assert.equal(updated?.email, 'nouveau@test.fr');
  assert.equal(contacts.get(secondary.id), null);

  const remaining = contacts.listByClient(client.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]?.name, 'Ancien Principal');

  assert.equal(service.promoteToPrimary(client.id, 99999), null);
  db.close();
});

test('promeut un contact même sans contact principal existant', () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const service = new ClientContactService(db, clients, contacts);

  const client = clients.create(
    makeClientInput({
      name: 'Sans Principal',
      contactName: null,
      contactRole: null,
      contactAddress: null,
      phone: null,
      email: null,
    }),
  );
  const contact = contacts.create(client.id, {
    name: 'Unique',
    role: 'Client',
    address: 'Sur place',
    phone: null,
    email: 'unique@test.fr',
  });

  const updated = service.promoteToPrimary(client.id, contact.id);
  assert.equal(updated?.contact_name, 'Unique');
  assert.equal(contacts.listByClient(client.id).length, 0);

  db.close();
});
