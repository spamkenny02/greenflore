import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ImportStaging } from '../src/services/import-staging.js';

test('stocke, recharge et supprime un import temporaire', () => {
  const directory = mkdtempSync(join(tmpdir(), 'greenflore-staging-'));
  const staging = new ImportStaging(directory);

  const saved = staging.save(Buffer.from('contenu xlsx'), 'clients.xlsx');
  assert.equal(saved.originalName, 'clients.xlsx');

  const loaded = staging.load(saved.token);
  assert.equal(loaded?.originalName, 'clients.xlsx');
  assert.deepEqual(loaded?.buffer, Buffer.from('contenu xlsx'));

  // Le jeton est validé : pas de traversée de chemin.
  assert.equal(staging.load('../etc/passwd'), null);
  assert.equal(staging.load('invalide'), null);

  staging.delete(saved.token);
  assert.equal(staging.load(saved.token), null);

  rmSync(directory, { recursive: true, force: true });
});
