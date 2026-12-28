import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { SheetConfigService } from '../src/services/sheet-config-service.js';

test('enregistre, recharge et réinitialise la configuration de la fiche', () => {
  const db = openDatabase(':memory:');
  const service = new SheetConfigService(db);

  const initial = service.get();
  assert.ok(initial.workTypes.includes('Tonte'));
  assert.equal(initial.sections.length, 0);

  const saved = service.save({
    workTypes: ['Tonte', 'Débroussaillage'],
    sections: [
      {
        id: 'acces',
        title: 'Accès',
        description: 'Comment entrer sur le terrain.',
        fields: [
          {
            id: 'portail',
            type: 'checkbox',
            label: 'Portail ouvert',
            placeholder: '',
          },
        ],
      },
    ],
  });
  assert.deepEqual(saved.workTypes, ['Tonte', 'Débroussaillage']);

  const reloaded = service.get();
  assert.equal(reloaded.sections[0]?.title, 'Accès');
  assert.equal(reloaded.sections[0]?.fields[0]?.label, 'Portail ouvert');

  assert.throws(() => service.save({ workTypes: [], sections: [] }), /au moins une case/);
  assert.throws(
    () => service.save({ workTypes: ['Tonte', 'tonte'], sections: [] }),
    /uniques/,
  );

  service.reset();
  assert.deepEqual(service.get().sections, []);
  assert.ok(service.get().workTypes.includes('Tonte'));
  db.close();
});
