import { z } from 'zod';
import type { Database } from '../db/database.js';
import type { ClientKind } from '../types.js';
import { CLIENT_KINDS } from '../util/client-kind.js';
import { nowIso } from '../util/dates.js';

export const CLIENT_REQUIRED_KEY = 'client_required_fields';

export interface ClientFormFieldDef {
  name: string;
  label: string;
  group: string;
}

/** Champs configurables (obligatoire ou non) par type de client. */
export const CLIENT_FORM_FIELDS: Record<ClientKind, ClientFormFieldDef[]> = {
  particulier: [
    { name: 'extra_part_civilite', label: 'Civilité', group: 'Identité' },
    { name: 'name', label: 'Nom', group: 'Identité' },
    { name: 'extra_part_prenom', label: 'Prénom', group: 'Identité' },
    { name: 'phone', label: 'Téléphone', group: 'Identité' },
    { name: 'email', label: 'E-mail', group: 'Identité' },
    { name: 'extra_part_tel2', label: 'Autre téléphone', group: 'Identité' },
    { name: 'extra_part_contact_pref', label: 'Mode de contact préféré', group: 'Identité' },
    { name: 'display_name', label: 'Nom utilisé par Greenflore', group: 'Identité' },
    { name: 'reference', label: 'N° client', group: 'Identité' },
    { name: 'address', label: 'Adresse du client', group: 'Adresse' },
    { name: 'extra_part_chantier_adresse', label: 'Adresse du chantier', group: 'Adresse du chantier' },
    { name: 'extra_part_site_civilite', label: 'Civilité du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_site_nom', label: 'Nom du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_site_prenom', label: 'Prénom du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_site_fonction', label: 'Fonction du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_site_tel', label: 'Téléphone du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_site_mail', label: 'E-mail du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_part_logement', label: 'Type de logement', group: 'Intervention' },
    { name: 'extra_part_surface', label: 'Surface à entretenir (m²)', group: 'Intervention' },
    { name: 'extra_part_acces', label: 'Code d’accès / consignes', group: 'Intervention' },
    { name: 'contract_number', label: 'N° de contrat', group: 'Contrat annuel' },
    { name: 'visits_per_year', label: 'Nombre d’interventions par an', group: 'Contrat annuel' },
    { name: 'contract_started_on', label: 'Date initiale du contrat', group: 'Contrat annuel' },
    { name: 'contract_review_on', label: 'Date de révision du contrat', group: 'Contrat annuel' },
    { name: 'monthly_amount', label: 'Montant mensuel HT (€)', group: 'Contrat annuel' },
    { name: 'annual_amount', label: 'Montant annuel HT (€)', group: 'Contrat annuel' },
  ],
  copropriete: [
    { name: 'name', label: 'Nom du client', group: 'Identité' },
    { name: 'extra_copro_nom', label: 'Nom de la résidence', group: 'Identité' },
    { name: 'address', label: 'Adresse de la résidence', group: 'Adresse' },
    { name: 'extra_syndic_type', label: 'Type de syndic', group: 'Syndic' },
    { name: 'extra_syndic_cabinet', label: 'Cabinet / nom du syndic', group: 'Syndic' },
    { name: 'extra_syndic_gestionnaire', label: 'Gestionnaire', group: 'Syndic' },
    { name: 'extra_syndic_tel', label: 'Téléphone du syndic', group: 'Syndic' },
    { name: 'extra_syndic_email', label: 'E-mail du syndic', group: 'Syndic' },
  ],
  entreprise: [
    { name: 'name', label: 'Nom du client', group: 'Identité' },
    { name: 'extra_ent_raison', label: 'Raison sociale', group: 'Identité' },
    { name: 'address', label: 'Adresse du siège', group: 'Adresse' },
    { name: 'extra_ent_siren', label: 'SIREN', group: 'Identité' },
    { name: 'extra_ent_siret', label: 'SIRET', group: 'Identité' },
    { name: 'phone', label: 'Téléphone', group: 'Contact' },
    { name: 'email', label: 'E-mail', group: 'Contact' },
    { name: 'extra_ent_fact_email', label: 'E-mail de facturation', group: 'Facturation' },
  ],
  institution: [
    { name: 'name', label: 'Nom du client', group: 'Identité' },
    { name: 'extra_inst_nom', label: "Nom de l'organisme", group: 'Identité' },
    { name: 'address', label: "Adresse de l'établissement", group: 'Adresse' },
    { name: 'extra_inst_type', label: 'Nature', group: 'Identité' },
    { name: 'extra_inst_siret', label: 'SIRET', group: 'Identité' },
    { name: 'phone', label: 'Téléphone', group: 'Contact' },
    { name: 'email', label: 'E-mail', group: 'Contact' },
    { name: 'extra_inst_fact_email', label: 'E-mail de facturation', group: 'Facturation' },
  ],
};

export type ClientRequiredConfig = Record<ClientKind, string[]>;

export function defaultClientRequiredConfig(): ClientRequiredConfig {
  return {
    particulier: [
      'name',
      'extra_part_prenom',
      'phone',
      'email',
      'address',
    ],
    copropriete: ['name', 'extra_copro_nom', 'address'],
    entreprise: ['name', 'extra_ent_raison', 'address'],
    institution: ['name', 'extra_inst_nom', 'address'],
  };
}

const configSchema = z.object({
  particulier: z.array(z.string()).default([]),
  copropriete: z.array(z.string()).default([]),
  entreprise: z.array(z.string()).default([]),
  institution: z.array(z.string()).default([]),
});

export class ClientFieldsService {
  constructor(private readonly db: Database) {}

  get(): ClientRequiredConfig {
    const row = this.db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(CLIENT_REQUIRED_KEY) as unknown as { value?: string } | undefined;
    const defaults = defaultClientRequiredConfig();
    if (!row?.value) return defaults;

    try {
      const parsed = configSchema.safeParse(JSON.parse(row.value));
      if (!parsed.success) return defaults;
      const result = { ...defaults };
      for (const kind of CLIENT_KINDS) {
        const allowed = new Set(CLIENT_FORM_FIELDS[kind].map((field) => field.name));
        result[kind] = parsed.data[kind].filter((name) => allowed.has(name));
      }
      return result;
    } catch {
      return defaults;
    }
  }

  save(input: unknown): ClientRequiredConfig {
    const parsed = configSchema.parse(input);
    const cleaned = defaultClientRequiredConfig();
    for (const kind of CLIENT_KINDS) {
      const allowed = new Set(CLIENT_FORM_FIELDS[kind].map((field) => field.name));
      cleaned[kind] = [...new Set(parsed[kind].filter((name) => allowed.has(name)))];
    }
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE
           SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(CLIENT_REQUIRED_KEY, JSON.stringify(cleaned), nowIso());
    return cleaned;
  }
}
