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

test('applique les champs obligatoires configurés par type', () => {
  const parsed = parseClientForm(
    {
      kind: 'particulier',
      name: 'Dupont',
      phone: '0612345678',
      email: 'dupont@example.fr',
      address: '12 rue des Lilas 75020 Paris',
    },
    ['name', 'extra_part_prenom', 'address'],
  );
  assert.equal(parsed.input, undefined);
  assert.equal(parsed.errors.extra_part_prenom, 'Champ obligatoire.');
});

test('collecte les champs spécifiques au type de client dans extra', () => {
  const parsed = parseClientForm({
    kind: 'entreprise',
    name: 'Boulangerie Martin',
    extra_ent_raison: 'Martin SAS',
    extra_ent_siren: '123456789',
    extra_ent_bon: 'on',
    extra_ent_ctc_fonction: '  Gérante  ',
  });
  assert.equal(parsed.input?.extra?.ent_raison, 'Martin SAS');
  assert.equal(parsed.input?.extra?.ent_siren, '123456789');
  assert.equal(parsed.input?.extra?.ent_bon, true);
  assert.equal(parsed.input?.extra?.ent_ctc_fonction, 'Gérante');
});
