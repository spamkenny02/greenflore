import assert from 'node:assert/strict';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { openDatabase } from '../src/db/database.js';
import { ClientContactRepository } from '../src/repositories/client-contact-repository.js';
import { ClientRepository } from '../src/repositories/client-repository.js';
import {
  buildClientsWorkbook,
  listClientFileSheets,
  parseClientFile,
} from '../src/services/client-xlsx.js';
import {
  inferClientKind,
  parseAmountToCents,
  parseDurationMinutes,
  parseFlexibleDate,
  splitPostalCity,
} from '../src/util/data.js';
import { makeClientInput } from './helpers.js';

const SAMPLE_CSV = `\uFEFFN°;N° de contrat;Date contrat initial ;Date dernier contrat;SAP ou NON SAP;Nb/an;Temps estimé;Nom du client;Nom utilisé par GREENFLORE;  Montant mensuelle HT ; Montant  Annuel HT  ;Date révison contrat;Adresse du chantier;Ville ;Contact;Type de contact;Adresse contact;Tél contact;Mail contact;Date signature;Rem
1;;13/12/2024;;Non SAP;8;4h;M et Mme VIGNAUD;VIGNEAU; 149,00 € ; 1 192,00 € ;01/03/2027;53 avenue des perdrix;93370 MONTFERMEIL;Mme VIGNAUD;Client;Sur place;01 71 85 45 18;vignaud.fulyown.flavia@gmail.com;;
;;;;;;;;;;;;;;M GRAU;Client;Sur place;06 98 02 04 76;sgrau@webcompetence.com;;
5;;;;Non SAP;12;1,5h;M. WYCISCK;WYCISCK; -   € ; -   € ;;61 boulevard de l'Ouest;93340 LE RAINCY;M. WYCISCK;Client;Sur place;06 63 70 16 24;gregorywycisck@hotmail.com;;
;;;;;;;;;;;;;;;;;;gregorywycisck@icloud.com;;
;;;;;;;;;; -   € ;;;;;;;;;;
2;;02/05/2022;;Non SAP;12;4h;"M et Mme GRAU-
PARISOT";PARISOT; 80,00 € ; 960,00 € ;02/05/2022;7 Allée des Brulis;93340 LE RAINCY;Mme PARISOT;Cliente;Sur place;06 50 34 14 96;mparisot@webcompetence.com;;
`;

test('normalise montants, durées, dates et villes', () => {
  assert.equal(parseAmountToCents(' 1 192,00 € '), 119200);
  assert.equal(parseAmountToCents('149'), 14900);
  assert.equal(parseAmountToCents('- €'), null);
  assert.equal(parseAmountToCents(''), null);

  assert.equal(parseDurationMinutes('4h', 'hours'), 240);
  assert.equal(parseDurationMinutes('1,5h'), 90);
  assert.equal(parseDurationMinutes('4 h 30'), 270);
  assert.equal(parseDurationMinutes(240, 'minutes'), 240);
  assert.equal(parseDurationMinutes(4, 'hours'), 240);

  assert.equal(parseFlexibleDate('13/12/2024'), '2024-12-13');
  assert.equal(parseFlexibleDate('2024-12-13'), '2024-12-13');
  assert.equal(parseFlexibleDate('32/13/2024'), null);
  assert.equal(parseFlexibleDate(''), null);

  assert.deepEqual(splitPostalCity('93370 MONTFERMEIL'), {
    postalCode: '93370',
    city: 'MONTFERMEIL',
  });
  assert.deepEqual(splitPostalCity('LE RAINCY'), { postalCode: null, city: 'LE RAINCY' });

  assert.equal(inferClientKind('Greenflore SAS'), 'entreprise');
  assert.equal(inferClientKind('Mairie de Gagny'), 'institution');
  assert.equal(inferClientKind('Copropriété Les Tilleuls'), 'copropriete');
  assert.equal(inferClientKind('M et Mme VIGNAUD'), 'particulier');
});

test('importe le CSV historique, contacts multiples compris', async () => {
  const result = await parseClientFile(
    Buffer.from(SAMPLE_CSV, 'utf8'),
    'DOSSIER CLIENTS.csv',
  );

  assert.equal(result.clients.length, 3);
  const first = result.clients[0]!;
  assert.equal(first.client.name, 'M et Mme VIGNAUD');
  assert.equal(first.client.displayName, 'VIGNEAU');
  assert.equal(first.client.kind, 'particulier');
  assert.equal(first.client.postalCode, '93370');
  assert.equal(first.client.city, 'MONTFERMEIL');
  assert.equal(first.client.estimatedMinutes, 240);
  assert.equal(first.client.visitsPerYear, 8);
  assert.equal(first.client.monthlyAmountCents, 14900);
  assert.equal(first.client.annualAmountCents, 119200);
  assert.equal(first.client.contractStartedOn, '2024-12-13');
  assert.equal(first.client.sapStatus, 'NON SAP');
  assert.equal(first.client.email, 'vignaud.fulyown.flavia@gmail.com');
  assert.equal(first.client.phone, '01 71 85 45 18');
  assert.equal(first.client.city, 'MONTFERMEIL');
  assert.equal(first.contacts.length, 1);
  assert.equal(first.contacts[0]?.name, 'M GRAU');
  assert.equal(first.contacts[0]?.phone, '06 98 02 04 76');

  const second = result.clients[1]!;
  assert.equal(second.client.name, 'M. WYCISCK');
  assert.equal(second.client.monthlyAmountCents, null);
  assert.equal(second.client.estimatedMinutes, 90);
  assert.equal(second.client.email, 'gregorywycisck@hotmail.com');
  assert.equal(second.contacts.length, 1);
  assert.equal(second.contacts[0]?.email, 'gregorywycisck@icloud.com');

  // Nom sur deux lignes entre guillemets, comme dans le CSV d'origine.
  const third = result.clients[2]!;
  assert.match(third.client.name, /GRAU-\s*PARISOT/);
  assert.equal(third.client.displayName, 'PARISOT');
  assert.equal(third.client.monthlyAmountCents, 8000);
});

test('regroupe les lignes de contact quand le nom du client est répété', async () => {
  const csv = `\uFEFFN°;Nom du client;Nom utilisé par GREENFLORE;Ville ;Contact;Type de contact;Adresse contact;Tél contact;Mail contact
5;M. WYCISCK;WYCISCK;93340 LE RAINCY;M. WYCISCK;Client;Sur place;06 63 70 16 24;gregorywycisck@hotmail.com
5;M. WYCISCK;WYCISCK;93340 LE RAINCY;M. WYCISCK;Client;Sur place;;gregorywycisck@icloud.com
5;M. WYCISCK;WYCISCK;93340 LE RAINCY;Mme WYCISCK;Epouse;Sur place;07 71 73 70 70;NR
`;

  const result = await parseClientFile(Buffer.from(csv, 'utf8'), 'clients.csv');
  assert.equal(result.clients.length, 1);

  const record = result.clients[0]!;
  assert.equal(record.client.name, 'M. WYCISCK');
  assert.equal(record.client.contactName, 'M. WYCISCK');
  assert.equal(record.client.email, 'gregorywycisck@hotmail.com');
  assert.equal(record.contacts.length, 2);
  assert.equal(record.contacts[0]?.email, 'gregorywycisck@icloud.com');
  assert.equal(record.contacts[1]?.name, 'Mme WYCISCK');
});

test('importe la feuille choisie dans un classeur multi-feuilles', async () => {
  const workbook = new ExcelJS.Workbook();
  const january = workbook.addWorksheet('Janvier');
  january.addRow(['Nom du client', 'Ville']);
  january.addRow(['Client Janvier', '75000 PARIS']);
  const february = workbook.addWorksheet('Février');
  february.addRow(['Nom du client', 'Ville']);
  february.addRow(['Client Février', '69000 LYON']);

  const buffer = Buffer.from((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
  assert.deepEqual(await listClientFileSheets(buffer, 'test.xlsx'), ['Janvier', 'Février']);

  const result = await parseClientFile(buffer, 'test.xlsx', 'Février');
  assert.equal(result.clients.length, 1);
  assert.equal(result.clients[0]?.client.name, 'Client Février');
  assert.equal(result.clients[0]?.client.city, 'LYON');

  await assert.rejects(
    () => parseClientFile(buffer, 'test.xlsx', 'Mars'),
    /n'existe pas/,
  );
});

test('export XLSX puis réimport : aller-retour complet', async () => {
  const db = openDatabase(':memory:');
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);

  const client = clients.create(
    makeClientInput({
      name: 'Greenflore Client',
      displayName: 'GREENFLORE',
      kind: 'entreprise',
    }),
  );
  contacts.create(client.id, {
    name: 'M. Martin',
    role: 'Gardien',
    address: 'Ailleurs',
    phone: '0102030405',
    email: 'martin@test.fr',
  });

  const buffer = await buildClientsWorkbook(clients.list(), contacts.listAll());
  const result = await parseClientFile(buffer, 'export.xlsx');

  assert.equal(result.clients.length, 1);
  const imported = result.clients[0]!;
  assert.equal(imported.client.name, 'Greenflore Client');
  assert.equal(imported.client.displayName, 'GREENFLORE');
  assert.equal(imported.client.kind, 'entreprise');
  assert.equal(imported.client.reference, '42');
  assert.equal(imported.client.monthlyAmountCents, 14900);
  assert.equal(imported.client.annualAmountCents, 178800);
  assert.equal(imported.client.estimatedMinutes, 120);
  assert.equal(imported.client.contractStartedOn, '2024-01-01');
  assert.equal(imported.client.contactName, 'Mme ACME');
  assert.equal(imported.contacts.length, 1);
  assert.equal(imported.contacts[0]?.name, 'M. Martin');

  db.close();
});
