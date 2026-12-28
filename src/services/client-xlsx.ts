import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import type {
  Client,
  ClientContact,
  ClientContactInput,
  ClientInput,
  ClientKind,
} from '../types.js';
import {
  cleanText,
  inferClientKind,
  normalizeHeader,
  parseAmountToCents,
  parseDurationMinutes,
  parseFlexibleDate,
  parseIntOrNull,
  splitPostalCity,
} from '../util/data.js';
import { CLIENT_KIND_LABELS } from '../util/client-kind.js';

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const CLIENT_COLUMNS: Array<{ header: string; key: string; width: number }> = [
  { header: 'N°', key: 'reference', width: 10 },
  { header: 'Type', key: 'kind', width: 12 },
  { header: 'Nom du client', key: 'name', width: 30 },
  { header: 'Nom utilisé', key: 'displayName', width: 22 },
  { header: 'Société', key: 'company', width: 22 },
  { header: 'N° de contrat', key: 'contractNumber', width: 14 },
  { header: 'SAP', key: 'sapStatus', width: 10 },
  { header: 'Nb/an', key: 'visitsPerYear', width: 8 },
  { header: 'Temps estimé (min)', key: 'estimatedMinutes', width: 14 },
  { header: 'Montant mensuel HT (€)', key: 'monthlyAmount', width: 18 },
  { header: 'Montant annuel HT (€)', key: 'annualAmount', width: 18 },
  { header: 'Date contrat initial', key: 'contractStartedOn', width: 16 },
  { header: 'Date dernier contrat', key: 'contractLastOn', width: 16 },
  { header: 'Date révision contrat', key: 'contractReviewOn', width: 16 },
  { header: 'Date signature', key: 'signedOn', width: 14 },
  { header: 'Adresse du chantier', key: 'address', width: 34 },
  { header: 'Code postal', key: 'postalCode', width: 10 },
  { header: 'Ville', key: 'city', width: 20 },
  { header: 'Contact principal', key: 'contactName', width: 24 },
  { header: 'Rôle du contact', key: 'contactRole', width: 14 },
  { header: 'Adresse contact', key: 'contactAddress', width: 16 },
  { header: 'Téléphone', key: 'phone', width: 16 },
  { header: 'E-mail', key: 'email', width: 30 },
  { header: 'Remarques', key: 'remarks', width: 30 },
  { header: 'Notes', key: 'notes', width: 30 },
];

const CONTACT_COLUMNS: Array<{ header: string; key: string; width: number }> = [
  { header: 'N°', key: 'reference', width: 10 },
  { header: 'Nom du client', key: 'clientName', width: 30 },
  { header: 'Nom du contact', key: 'name', width: 24 },
  { header: 'Rôle', key: 'role', width: 14 },
  { header: 'Adresse', key: 'address', width: 16 },
  { header: 'Téléphone', key: 'phone', width: 16 },
  { header: 'E-mail', key: 'email', width: 30 },
];

function styleSheet(sheet: ExcelJS.Worksheet): void {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F8F46' } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };
}

function amountValue(cents: number | null): number | '' {
  return cents === null ? '' : cents / 100;
}

export async function buildClientsWorkbook(
  clients: Client[],
  contacts: ClientContact[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Greenflore';
  workbook.created = new Date();

  const clientsSheet = workbook.addWorksheet('Clients');
  clientsSheet.columns = CLIENT_COLUMNS.map(({ header, key, width }) => ({
    header,
    key,
    width,
  }));

  for (const client of clients) {
    clientsSheet.addRow({
      reference: client.reference ?? '',
      kind: CLIENT_KIND_LABELS[client.kind],
      name: client.name,
      displayName: client.display_name ?? '',
      company: client.company ?? '',
      contractNumber: client.contract_number ?? '',
      sapStatus: client.sap_status ?? '',
      visitsPerYear: client.visits_per_year ?? '',
      estimatedMinutes: client.estimated_minutes ?? '',
      monthlyAmount: amountValue(client.monthly_amount_cents),
      annualAmount: amountValue(client.annual_amount_cents),
      contractStartedOn: client.contract_started_on ?? '',
      contractLastOn: client.contract_last_on ?? '',
      contractReviewOn: client.contract_review_on ?? '',
      signedOn: client.signed_on ?? '',
      address: client.address ?? '',
      postalCode: client.postal_code ?? '',
      city: client.city ?? '',
      contactName: client.contact_name ?? '',
      contactRole: client.contact_role ?? '',
      contactAddress: client.contact_address ?? '',
      phone: client.phone ?? '',
      email: client.email ?? '',
      remarks: client.remarks ?? '',
      notes: client.notes ?? '',
    });
  }

  clientsSheet.getColumn('monthlyAmount').numFmt = '#,##0.00 €';
  clientsSheet.getColumn('annualAmount').numFmt = '#,##0.00 €';
  styleSheet(clientsSheet);

  const contactsSheet = workbook.addWorksheet('Contacts');
  contactsSheet.columns = CONTACT_COLUMNS.map(({ header, key, width }) => ({
    header,
    key,
    width,
  }));

  const clientById = new Map(clients.map((client) => [client.id, client]));
  for (const contact of contacts) {
    const client = clientById.get(contact.client_id);
    contactsSheet.addRow({
      reference: client?.reference ?? '',
      clientName: client?.name ?? '',
      name: contact.name,
      role: contact.role ?? '',
      address: contact.address ?? '',
      phone: contact.phone ?? '',
      email: contact.email ?? '',
    });
  }
  styleSheet(contactsSheet);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

type ClientField =
  | 'reference'
  | 'kind'
  | 'name'
  | 'displayName'
  | 'company'
  | 'contractNumber'
  | 'sapStatus'
  | 'visitsPerYear'
  | 'estimatedHours'
  | 'estimatedMinutes'
  | 'monthlyAmount'
  | 'annualAmount'
  | 'contractStartedOn'
  | 'contractLastOn'
  | 'contractReviewOn'
  | 'signedOn'
  | 'address'
  | 'postalCode'
  | 'city'
  | 'contactName'
  | 'contactRole'
  | 'contactAddress'
  | 'phone'
  | 'email'
  | 'remarks'
  | 'notes';

type ContactField =
  | 'reference'
  | 'clientName'
  | 'name'
  | 'role'
  | 'address'
  | 'phone'
  | 'email';

const CLIENT_HEADER_ALIASES: Record<string, ClientField> = {
  n: 'reference',
  'n°': 'reference',
  no: 'reference',
  numero: 'reference',
  num: 'reference',
  'n client': 'reference',
  'n° client': 'reference',
  reference: 'reference',
  type: 'kind',
  'type de client': 'kind',
  'entreprise/particulier': 'kind',
  'nom du client': 'name',
  client: 'name',
  nom: 'name',
  'nom utilise': 'displayName',
  'nom utilise par greenflore': 'displayName',
  societe: 'company',
  'n° de contrat': 'contractNumber',
  'n de contrat': 'contractNumber',
  'numero de contrat': 'contractNumber',
  contrat: 'contractNumber',
  sap: 'sapStatus',
  'sap ou non sap': 'sapStatus',
  'nb/an': 'visitsPerYear',
  'nb / an': 'visitsPerYear',
  'nombre de visites': 'visitsPerYear',
  'visites/an': 'visitsPerYear',
  'temps estime': 'estimatedHours',
  'temps estime (h)': 'estimatedHours',
  'temps estime (min)': 'estimatedMinutes',
  duree: 'estimatedMinutes',
  'montant mensuelle ht': 'monthlyAmount',
  'montant mensuel ht': 'monthlyAmount',
  'montant mensuel ht (€)': 'monthlyAmount',
  'montant annuel ht': 'annualAmount',
  'montant annuel ht (€)': 'annualAmount',
  'date contrat initial': 'contractStartedOn',
  'date contrat': 'contractStartedOn',
  'date debut contrat': 'contractStartedOn',
  'date dernier contrat': 'contractLastOn',
  'date revision contrat': 'contractReviewOn',
  'date revison contrat': 'contractReviewOn',
  'date signature': 'signedOn',
  'adresse du chantier': 'address',
  adresse: 'address',
  'code postal': 'postalCode',
  cp: 'postalCode',
  ville: 'city',
  contact: 'contactName',
  'contact principal': 'contactName',
  'type de contact': 'contactRole',
  'role du contact': 'contactRole',
  role: 'contactRole',
  'adresse contact': 'contactAddress',
  'tel contact': 'phone',
  telephone: 'phone',
  tel: 'phone',
  'mail contact': 'email',
  email: 'email',
  'e-mail': 'email',
  mail: 'email',
  rem: 'remarks',
  remarque: 'remarks',
  remarques: 'remarks',
  notes: 'notes',
};

const CONTACT_HEADER_ALIASES: Record<string, ContactField> = {
  n: 'reference',
  'n°': 'reference',
  reference: 'reference',
  'nom du client': 'clientName',
  client: 'clientName',
  'nom du contact': 'name',
  contact: 'name',
  nom: 'name',
  role: 'role',
  'type de contact': 'role',
  adresse: 'address',
  'adresse contact': 'address',
  telephone: 'phone',
  tel: 'phone',
  'tel contact': 'phone',
  email: 'email',
  'e-mail': 'email',
  mail: 'email',
  'mail contact': 'email',
};

export interface ImportedClientRecord {
  client: ClientInput;
  contacts: ClientContactInput[];
}

export interface ClientImportResult {
  clients: ImportedClientRecord[];
  warnings: string[];
  rowsRead: number;
}

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          part && typeof part === 'object' && 'text' in part ? String(part.text) : '',
        )
        .join('');
    }
    if ('text' in record) return String(record.text ?? '');
    if ('result' in record) return toText(record.result);
    if ('hyperlink' in record) return String(record.text ?? record.hyperlink ?? '');
  }
  return String(value);
}

function isBlank(value: unknown): boolean {
  return toText(value).trim() === '';
}

function sheetRows(sheet: ExcelJS.Worksheet): unknown[][] {
  const rows: unknown[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row) => {
    const values: unknown[] = [];
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      values[columnNumber - 1] = cell.value;
    });
    rows.push(values);
  });
  return rows;
}

function findHeaderRow(rows: unknown[][], aliases: Record<string, unknown>): number {
  for (let index = 0; index < Math.min(rows.length, 10); index += 1) {
    const row = rows[index] ?? [];
    let matches = 0;
    for (const cell of row) {
      if (aliases[normalizeHeader(toText(cell))]) matches += 1;
    }
    if (matches >= 2) return index;
  }
  return -1;
}

function mapHeaders<K extends string>(
  row: unknown[],
  aliases: Record<string, K>,
): Array<K | null> {
  return row.map((cell) => aliases[normalizeHeader(toText(cell))] ?? null);
}

function detectDelimiter(buffer: Buffer): string {
  const firstLine = buffer.toString('utf8').split(/\r?\n/, 1)[0] ?? '';
  const counts: Array<[string, number]> = [
    [';', (firstLine.match(/;/g) ?? []).length],
    [',', (firstLine.match(/,/g) ?? []).length],
    ['\t', (firstLine.match(/\t/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0]?.[1] ? counts[0][0] : ';';
}

function normalizeSap(value: unknown): string | null {
  const text = cleanText(toText(value));
  if (!text) return null;
  const normalized = normalizeHeader(text);
  if (normalized === 'non sap' || normalized === 'non-sap') return 'NON SAP';
  if (normalized === 'sap') return 'SAP';
  return text;
}

function cleanEmail(value: unknown): string | null {
  const text = cleanText(toText(value));
  if (!text || !text.includes('@')) return null;
  return text;
}

function cleanPhone(value: unknown): string | null {
  return cleanText(toText(value));
}

function parseKind(value: unknown, name: string): ClientKind {
  const normalized = normalizeHeader(toText(value));
  if (normalized.includes('copropri')) return 'copropriete';
  if (
    normalized.includes('institution') ||
    normalized.includes('mairie') ||
    normalized.includes('administration')
  ) {
    return 'institution';
  }
  if (normalized.includes('entreprise') || normalized.includes('professionnel')) {
    return 'entreprise';
  }
  if (normalized.includes('particulier')) return 'particulier';
  return inferClientKind(name);
}

function contactFrom(
  data: Partial<Record<ClientField, unknown>>,
  fallbackName: string | null,
): ClientContactInput {
  return {
    name: cleanText(toText(data.contactName)) ?? fallbackName ?? 'Contact secondaire',
    role: cleanText(toText(data.contactRole)),
    address: cleanText(toText(data.contactAddress)),
    phone: cleanPhone(data.phone),
    email: cleanEmail(data.email),
  };
}

function hasPrimaryContact(client: ClientInput): boolean {
  return Boolean(
    client.contactName || client.email || client.phone || client.contactRole || client.contactAddress,
  );
}

function fillPrimaryContact(client: ClientInput, contact: ClientContactInput): void {
  client.contactName = contact.name;
  client.contactRole = contact.role;
  client.contactAddress = contact.address;
  client.phone = contact.phone;
  client.email = contact.email;
}

function contactKey(contact: ClientContactInput): string {
  return [
    normalizeHeader(contact.name),
    contact.phone ?? '',
    (contact.email ?? '').toLowerCase(),
    normalizeHeader(contact.role ?? ''),
    normalizeHeader(contact.address ?? ''),
  ].join('|');
}

/** Ajoute un contact au client courant, sans doublon exact. */
function addContact(record: ImportedClientRecord, contact: ClientContactInput): void {
  if (!hasPrimaryContact(record.client)) {
    fillPrimaryContact(record.client, contact);
    return;
  }

  const primary: ClientContactInput = {
    name: record.client.contactName ?? '',
    role: record.client.contactRole,
    address: record.client.contactAddress,
    phone: record.client.phone,
    email: record.client.email,
  };

  const key = contactKey(contact);
  if (key === contactKey(primary)) return;
  if (record.contacts.some((entry) => contactKey(entry) === key)) return;
  record.contacts.push(contact);
}

/**
 * Détecte une ligne de contact où le nom du client est répété (export à plat) :
 * même nom, même n° et adresse compatible. On la rattache au client courant
 * au lieu de créer un doublon.
 */
function sameClientAsCurrent(
  current: ImportedClientRecord | null,
  data: Partial<Record<ClientField, unknown>>,
): boolean {
  if (!current) return false;

  const name = cleanText(toText(data.name));
  if (!name || normalizeHeader(name) !== normalizeHeader(current.client.name)) return false;

  const reference = cleanText(toText(data.reference));
  if (reference && current.client.reference && reference !== current.client.reference) {
    return false;
  }

  const city = splitPostalCity(cleanText(toText(data.city))).city;
  const pairs: Array<[unknown, string | null]> = [
    [data.address, current.client.address],
    [data.contractNumber, current.client.contractNumber],
    [city, current.client.city],
  ];

  for (const [raw, existing] of pairs) {
    const value = cleanText(toText(raw));
    if (value && existing && normalizeHeader(value) !== normalizeHeader(existing)) {
      return false;
    }
  }

  return true;
}

function dateOrWarn(
  raw: unknown,
  label: string,
  rowNumber: number,
  warnings: string[],
): string | null {
  const text = cleanText(toText(raw));
  if (!text) return null;
  const parsed = parseFlexibleDate(raw);
  if (!parsed) warnings.push(`Ligne ${rowNumber} : ${label} invalide « ${text} ».`);
  return parsed;
}

function buildClient(
  data: Partial<Record<ClientField, unknown>>,
  rowNumber: number,
  warnings: string[],
): ClientInput {
  const name = cleanText(toText(data.name)) ?? 'Client sans nom';
  const cityRaw = cleanText(toText(data.city));
  const postalRaw = cleanText(toText(data.postalCode));
  const cityParts = splitPostalCity(cityRaw);

  const estimatedMinutes = data.estimatedMinutes !== undefined
    ? parseDurationMinutes(data.estimatedMinutes, 'minutes')
    : parseDurationMinutes(data.estimatedHours, 'hours');

  return {
    name,
    displayName: cleanText(toText(data.displayName)),
    company: cleanText(toText(data.company)),
    kind: parseKind(data.kind, name),
    email: null,
    phone: null,
    address: cleanText(toText(data.address)),
    postalCode: postalRaw ?? cityParts.postalCode,
    city: cityParts.city,
    notes: cleanText(toText(data.notes)),
    reference: cleanText(toText(data.reference)),
    contractNumber: cleanText(toText(data.contractNumber)),
    contractStartedOn: dateOrWarn(
      data.contractStartedOn,
      'date de contrat initial',
      rowNumber,
      warnings,
    ),
    contractLastOn: dateOrWarn(
      data.contractLastOn,
      'date de dernier contrat',
      rowNumber,
      warnings,
    ),
    sapStatus: normalizeSap(data.sapStatus),
    visitsPerYear: parseIntOrNull(data.visitsPerYear),
    estimatedMinutes,
    monthlyAmountCents: parseAmountToCents(data.monthlyAmount),
    annualAmountCents: parseAmountToCents(data.annualAmount),
    contractReviewOn: dateOrWarn(
      data.contractReviewOn,
      'date de révision',
      rowNumber,
      warnings,
    ),
    signedOn: dateOrWarn(data.signedOn, 'date de signature', rowNumber, warnings),
    remarks: cleanText(toText(data.remarks)),
    contactName: null,
    contactRole: null,
    contactAddress: null,
  };
}

function parseWorkbook(workbook: ExcelJS.Workbook, sheetName?: string): ClientImportResult {
  const sheets = workbook.worksheets;
  const clientSheet = sheetName
    ? sheets.find((sheet) => sheet.name === sheetName)
    : (sheets.find((sheet) => normalizeHeader(sheet.name) === 'clients') ?? sheets[0]);
  if (!clientSheet) {
    throw new Error(
      sheetName
        ? `La feuille « ${sheetName} » n'existe pas dans le fichier.`
        : 'Le fichier ne contient aucune feuille de données.',
    );
  }

  const rows = sheetRows(clientSheet);
  const headerIndex = findHeaderRow(rows, CLIENT_HEADER_ALIASES);
  if (headerIndex === -1) {
    throw new Error(
      'Impossible de trouver la ligne d’en-têtes. Le fichier doit contenir au moins « Nom du client ».',
    );
  }

  const headers = mapHeaders(rows[headerIndex] ?? [], CLIENT_HEADER_ALIASES);
  if (!headers.includes('name')) {
    throw new Error('La colonne « Nom du client » est obligatoire.');
  }

  const warnings: string[] = [];
  const clients: ImportedClientRecord[] = [];
  let current: ImportedClientRecord | null = null;
  let rowsRead = 0;

  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    const data: Partial<Record<ClientField, unknown>> = {};

    headers.forEach((key, columnIndex) => {
      if (!key) return;
      const raw = row[columnIndex];
      if (!isBlank(raw)) data[key] = raw;
    });

    if (Object.keys(data).length === 0) continue;
    rowsRead += 1;

    const name = cleanText(toText(data.name));
    const hasContact = [
      data.contactName,
      data.phone,
      data.email,
      data.contactRole,
      data.contactAddress,
    ].some((value) => !isBlank(value));

    // Nom de client répété sur une ligne de contact (export à plat) :
    // on complète le client courant au lieu de créer un doublon.
    if (name && current && sameClientAsCurrent(current, data)) {
      if (hasContact) addContact(current, contactFrom(data, name));
      continue;
    }

    if (!name) {
      if (hasContact) {
        const contact = contactFrom(data, current?.client.name ?? null);
        if (!current) {
          warnings.push(`Ligne ${index + 1} : contact ignoré (aucun client au-dessus).`);
        } else {
          addContact(current, contact);
        }
      }
      continue;
    }

    const client = buildClient(data, index + 1, warnings);
    current = { client, contacts: [] };
    clients.push(current);

    if (hasContact) {
      addContact(current, contactFrom(data, name));
    }
  }

  // Feuille « Contacts » optionnelle (format exporté par l'application).
  const contactSheet = sheets.find((sheet) => normalizeHeader(sheet.name) === 'contacts');
  if (contactSheet) {
    const contactRows = sheetRows(contactSheet);
    const contactHeaderIndex = findHeaderRow(contactRows, CONTACT_HEADER_ALIASES);
    if (contactHeaderIndex !== -1) {
      const contactHeaders = mapHeaders(
        contactRows[contactHeaderIndex] ?? [],
        CONTACT_HEADER_ALIASES,
      );

      for (let index = contactHeaderIndex + 1; index < contactRows.length; index += 1) {
        const row = contactRows[index] ?? [];
        const data: Partial<Record<ContactField, unknown>> = {};
        contactHeaders.forEach((key, columnIndex) => {
          if (!key) return;
          const raw = row[columnIndex];
          if (!isBlank(raw)) data[key] = raw;
        });

        if (Object.keys(data).length === 0) continue;
        const name = cleanText(toText(data.name));
        if (!name) continue;

        const reference = cleanText(toText(data.reference));
        const clientName = cleanText(toText(data.clientName));
        const target =
          (reference ? clients.find((entry) => entry.client.reference === reference) : null) ??
          (clientName ? clients.find((entry) => entry.client.name === clientName) : null);

        const contact: ClientContactInput = {
          name,
          role: cleanText(toText(data.role)),
          address: cleanText(toText(data.address)),
          phone: cleanPhone(data.phone),
          email: cleanEmail(data.email),
        };

        if (!target) {
          warnings.push(
            `Contacts : « ${name} » ignoré (client ${reference ?? clientName ?? 'inconnu'} introuvable).`,
          );
        } else {
          addContact(target, contact);
        }
      }
    }
  }

  return { clients, warnings, rowsRead };
}

async function loadWorkbook(buffer: Buffer, filename: string): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  if (/\.csv$/i.test(filename)) {
    const delimiter = detectDelimiter(buffer);
    const options = {
      parserOptions: { delimiter },
    } as Parameters<typeof workbook.csv.read>[1];
    await workbook.csv.read(Readable.from(buffer.toString('utf8')), options);
  } else {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  }
  return workbook;
}

/** Liste les feuilles d'un classeur (une seule entrée pour un CSV). */
export async function listClientFileSheets(
  buffer: Buffer,
  filename: string,
): Promise<string[]> {
  const workbook = await loadWorkbook(buffer, filename);
  return workbook.worksheets.map((sheet) => sheet.name);
}

export async function parseClientFile(
  buffer: Buffer,
  filename: string,
  sheetName?: string,
): Promise<ClientImportResult> {
  const workbook = await loadWorkbook(buffer, filename);
  return parseWorkbook(workbook, sheetName);
}
