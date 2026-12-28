import type { Database } from '../db/database.js';
import type { Client } from '../types.js';
import { nowIso } from '../util/dates.js';
import type { ClientContactRepository } from '../repositories/client-contact-repository.js';
import type { ClientRepository } from '../repositories/client-repository.js';

function sameContact(
  client: Client,
  contact: { name: string; role: string | null; address: string | null; phone: string | null; email: string | null },
): boolean {
  return (
    (client.contact_name ?? '') === contact.name &&
    (client.contact_role ?? '') === (contact.role ?? '') &&
    (client.contact_address ?? '') === (contact.address ?? '') &&
    (client.phone ?? '') === (contact.phone ?? '') &&
    (client.email ?? '') === (contact.email ?? '')
  );
}

export class ClientContactService {
  constructor(
    private readonly db: Database,
    private readonly clients: ClientRepository,
    private readonly contacts: ClientContactRepository,
  ) {}

  /**
   * Promeut un contact secondaire en contact principal.
   * L'ancien contact principal devient un contact secondaire (s'il existe).
   */
  promoteToPrimary(clientId: number, contactId: number): Client | null {
    const client = this.clients.get(clientId);
    const contact = this.contacts.get(contactId);
    if (!client || !contact || contact.client_id !== clientId) return null;

    const hasPrimary = Boolean(
      client.contact_name ||
        client.contact_role ||
        client.contact_address ||
        client.phone ||
        client.email,
    );

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE clients
           SET contact_name = ?, contact_role = ?, contact_address = ?,
               phone = ?, email = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          contact.name,
          contact.role,
          contact.address,
          contact.phone,
          contact.email,
          nowIso(),
          clientId,
        );

      this.db.prepare('DELETE FROM client_contacts WHERE id = ?').run(contactId);

      if (hasPrimary && !sameContact(client, contact)) {
        this.contacts.create(clientId, {
          name: client.contact_name ?? 'Ancien contact principal',
          role: client.contact_role,
          address: client.contact_address,
          phone: client.phone,
          email: client.email,
        });
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.clients.get(clientId);
  }
}
