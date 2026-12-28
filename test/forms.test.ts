import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseClientForm } from '../src/web/forms.js';

test('accepte les quatre types de clients', () => {
  for (const kind of ['particulier', 'entreprise', 'copropriete', 'institution']) {
    const parsed = parseClientForm({ kind, name: 'Client Test' });
    assert.equal(parsed.input?.kind, kind);
  }

  const fallback = parseClientForm({ kind: 'inconnu', name: 'Client Test' });
  assert.equal(fallback.input?.kind, 'particulier');
});
