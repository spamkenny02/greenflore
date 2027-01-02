import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { UserRepository } from '../src/repositories/user-repository.js';
import { VisitReportRepository } from '../src/repositories/visit-report-repository.js';
import { hashPassword } from '../src/util/passwords.js';
import { blankVisitReportState, type VisitReportState } from '../src/types.js';
import { visitReportStateSchema } from '../src/validation.js';

test('migrations 013-014 : comptes rendus de visite et champs clients par type', () => {
  const db = openDatabase(':memory:');
  assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 17);

  const users = new UserRepository(db);
  const admin = users.ensureAdmin('admin', hashPassword('secret123'));
  const reports = new VisitReportRepository(db);
  const state = blankVisitReportState('Julien Martin');
  state.info.client = 'Résidence Les Tilleuls';
  state.info.adresse = '8 bis avenue Maurice, Villemomble';
  state.zones.push({
    id: 'z1',
    nom: 'Pelouse',
    type: 'Pelouse',
    etat: 'Dégradé',
    probs: ['Avec beaucoup de mousse'],
    probAutre: '',
    typeAutre: '',
    obs: 'Mousse étendue à l’ombre',
    photos: [],
  });
  state.props.push({
    id: 'p1',
    titre: 'Scarification et sur-semis',
    zone: 'z1',
    prio: 'Court terme',
    delai: 'mars–avril',
    actions: ['Proposer un devis'],
    actionAutre: '',
    desc: 'Scarifier puis semer',
  });

  const created = reports.create(JSON.stringify(state), null, admin!.id);
  assert.ok(created.id > 0);
  assert.equal(reports.list().length, 1);

  const photo = reports.createPhoto(created.id, {
    zoneId: 'z1',
    filename: 'photo-1.jpg',
    originalName: 'pelouse.jpg',
    mime: 'image/jpeg',
    size: 1234,
  });
  assert.equal(photo.url, `/reports/${created.id}/photos/${photo.id}`);
  assert.equal(reports.photos(created.id).length, 1);

  const captioned = reports.updatePhotoCaption(created.id, photo.id, 'Zone ombragée');
  assert.equal(captioned?.caption, 'Zone ombragée');

  state.step = 3;
  state.synth = 'Reprise au printemps';
  const updated = reports.update(created.id, JSON.stringify(state), null);
  assert.equal((JSON.parse(updated!.state) as VisitReportState).synth, 'Reprise au printemps');

  assert.equal(reports.deletePhoto(created.id, photo.id), true);
  assert.equal(reports.photos(created.id).length, 0);
  assert.equal(reports.delete(created.id), true);
  assert.equal(reports.list().length, 0);
  db.close();
});

test('validation de l’état JSON d’un compte rendu', () => {
  const blank = blankVisitReportState('Marie');
  const parsed = visitReportStateSchema.parse(blank);
  assert.equal(parsed.info.kind, 'Résidence');
  assert.equal(parsed.info.visiteur, 'Marie');
  assert.equal(parsed.step, 0);

  const partial = visitReportStateSchema.parse({ step: '2', info: { client: 'Test' } });
  assert.equal(partial.step, 2);
  assert.equal(partial.info.client, 'Test');
  assert.equal(partial.info.surfaceNR, true);

  assert.equal(visitReportStateSchema.safeParse({ step: 9, info: {} }).success, false);
});
