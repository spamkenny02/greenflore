import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MIGRATIONS, openDatabase } from '../src/db/database.js';

test('la migration 009 conserve clients, contacts et interventions', () => {
  const directory = mkdtempSync(join(tmpdir(), 'greenflore-migration-'));
  const path = join(directory, 'db.sqlite');

  // Base à la version 8, avec des données déjà présentes.
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys = ON;');
  for (let index = 0; index < 8; index += 1) {
    raw.exec(MIGRATIONS[index]!);
  }
  raw.exec('PRAGMA user_version = 8;');

  raw
    .prepare('INSERT INTO clients (name, kind, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run('Ancien client', 'entreprise', '2026-01-01', '2026-01-01');
  const clientId = Number(
    (raw.prepare('SELECT last_insert_rowid() AS id').get() as { id: number }).id,
  );
  raw
    .prepare(
      'INSERT INTO client_contacts (client_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    )
    .run(clientId, 'Contact historique', '2026-01-01', '2026-01-01');
  raw
    .prepare(
      `INSERT INTO interventions
         (client_id, title, scheduled_at, duration_min, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(clientId, 'Intervention historique', '2026-02-01T09:00:00.000Z', 60, '2026-01-01', '2026-01-01');
  raw.close();

  const db = openDatabase(path);

  const count = (table: string): number =>
    Number(
      (db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }).c,
    );

  assert.equal(count('clients'), 1);
  assert.equal(count('client_contacts'), 1);
  assert.equal(count('interventions'), 1);
  assert.equal(
    (db.prepare('SELECT kind FROM clients WHERE id = ?').get(clientId) as { kind: string }).kind,
    'entreprise',
  );

  // Les nouveaux types sont acceptés.
  const insert = db.prepare(
    'INSERT INTO clients (name, kind, created_at, updated_at) VALUES (?, ?, ?, ?)',
  );
  insert.run('Copropriété Les Tilleuls', 'copropriete', '2026-01-01', '2026-01-01');
  insert.run('Mairie de Gagny', 'institution', '2026-01-01', '2026-01-01');

  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
