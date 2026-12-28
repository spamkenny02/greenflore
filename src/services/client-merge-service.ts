import type { Database } from '../db/database.js';
import type { Client } from '../types.js';
import { normalizeHeader } from '../util/data.js';
import { nowIso } from '../util/dates.js';
import type { ClientContactRepository } from '../repositories/client-contact-repository.js';
import type { ClientRepository } from '../repositories/client-repository.js';

export interface MergeResult {
  keeper: Client;
  duplicateName: string;
  movedContacts: number;
  movedInterventions: number;
}

export interface MergeManyResult {
  keeper: Client;
  mergedNames: string[];
  movedContacts: number;
  movedInterventions: number;
}

/** Colonnes textuelles/numériques reprises du doublon quand le gardé est vide. */
const MERGE_COLUMNS = [
  'display_name',
  'company',
  'email',
  'phone',
  'address',
  'postal_code',
  'city',
  'notes',
  'reference',
  'contract_number',
  'contract_started_on',
  'contract_last_on',
  'sap_status',
  'visits_per_year',
  'estimated_minutes',
  'monthly_amount_cents',
  'annual_amount_cents',
  'contract_review_on',
  'signed_on',
  'remarks',
  'contact_name',
  'contact_role',
  'contact_address',
] as const;

function contactKey(contact: {
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string | null;
  address: string | null;
}): string {
  return [
    normalizeHeader(contact.name ?? ''),
    contact.phone ?? '',
    (contact.email ?? '').toLowerCase(),
    normalizeHeader(contact.role ?? ''),
    normalizeHeader(contact.address ?? ''),
  ].join('|');
}

function primaryKey(client: Client): string | null {
  if (!client.contact_name && !client.phone && !client.email) return null;
  return contactKey({
    name: client.contact_name,
    phone: client.phone,
    email: client.email,
    role: client.contact_role,
    address: client.contact_address,
  });
}

export class ClientMergeService {
  constructor(
    private readonly db: Database,
    private readonly clients: ClientRepository,
    private readonly contacts: ClientContactRepository,
  ) {}

  /** Fusionne un doublon dans le client gardé. */
  merge(keeperId: number, duplicateId: number): MergeResult | null {
    if (keeperId === duplicateId) return null;

    const duplicate = this.clients.get(duplicateId);
    if (!duplicate || !this.clients.get(keeperId)) return null;

    const summary = this.runMerges(keeperId, [duplicateId]);
    if (!summary) return null;

    return {
      keeper: summary.keeper,
      duplicateName: duplicate.name,
      movedContacts: summary.movedContacts,
      movedInterventions: summary.movedInterventions,
    };
  }

  /** Fusionne plusieurs doublons dans le client gardé, en une transaction. */
  mergeMany(keeperId: number, duplicateIds: number[]): MergeManyResult | null {
    const ids = [...new Set(duplicateIds)].filter(
      (id) => Number.isSafeInteger(id) && id > 0 && id !== keeperId,
    );
    if (ids.length === 0 || !this.clients.get(keeperId)) return null;

    const duplicates = ids.map((id) => this.clients.get(id));
    if (duplicates.some((duplicate) => duplicate === null)) return null;

    const summary = this.runMerges(keeperId, ids);
    if (!summary) return null;

    return {
      keeper: summary.keeper,
      mergedNames: duplicates.map((duplicate) => duplicate!.name),
      movedContacts: summary.movedContacts,
      movedInterventions: summary.movedInterventions,
    };
  }

  private runMerges(
    keeperId: number,
    duplicateIds: number[],
  ): { keeper: Client; movedContacts: number; movedInterventions: number } | null {
    this.db.exec('BEGIN');
    try {
      let movedContacts = 0;
      let movedInterventions = 0;

      for (const duplicateId of duplicateIds) {
        const result = this.mergeOne(keeperId, duplicateId);
        movedContacts += result.contacts;
        movedInterventions += result.interventions;
      }

      this.db.exec('COMMIT');
      return {
        keeper: this.clients.get(keeperId)!,
        movedContacts,
        movedInterventions,
      };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private mergeOne(
    keeperId: number,
    duplicateId: number,
  ): { contacts: number; interventions: number } {
    const keeper = this.clients.get(keeperId)!;
    const duplicate = this.clients.get(duplicateId)!;

    const movedInterventions = Number(
      this.db
        .prepare('UPDATE interventions SET client_id = ? WHERE client_id = ?')
        .run(keeperId, duplicateId).changes,
    );

    const assignments = MERGE_COLUMNS.map(
      (column) => `${column} = COALESCE(NULLIF(${column}, ''), ?)`,
    ).join(', ');
    const duplicateValues = MERGE_COLUMNS.map(
      (column) =>
        (duplicate as unknown as Record<string, string | number | null>)[column] ?? null,
    );

    this.db
      .prepare(`UPDATE clients SET ${assignments}, updated_at = ? WHERE id = ?`)
      .run(...duplicateValues, nowIso(), keeperId);

    // Relit le gardé après complétion des champs pour comparer les contacts.
    const merged = this.clients.get(keeperId)!;
    const mergedPrimary = primaryKey(merged);
    const knownKeys = new Set<string>();
    if (mergedPrimary) knownKeys.add(mergedPrimary);
    for (const contact of this.contacts.listByClient(keeperId)) {
      knownKeys.add(contactKey(contact));
    }

    let movedContacts = 0;
    const duplicatePrimary = primaryKey(duplicate);
    if (duplicatePrimary && !knownKeys.has(duplicatePrimary)) {
      this.contacts.create(keeperId, {
        name: duplicate.contact_name ?? 'Contact du doublon',
        role: duplicate.contact_role,
        address: duplicate.contact_address,
        phone: duplicate.phone,
        email: duplicate.email,
      });
      knownKeys.add(duplicatePrimary);
      movedContacts += 1;
    }

    for (const contact of this.contacts.listByClient(duplicateId)) {
      const key = contactKey(contact);
      if (knownKeys.has(key)) continue;
      this.db
        .prepare('UPDATE client_contacts SET client_id = ? WHERE id = ?')
        .run(keeperId, contact.id);
      knownKeys.add(key);
      movedContacts += 1;
    }

    this.db.prepare('DELETE FROM clients WHERE id = ?').run(duplicateId);

    return { contacts: movedContacts, interventions: movedInterventions };
  }
}
