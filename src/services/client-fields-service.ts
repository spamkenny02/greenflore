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
    { name: 'name', label: 'Nom du client', group: 'La copropriété' },
    { name: 'display_name', label: 'Nom utilisé par Greenflore', group: 'La copropriété' },
    { name: 'extra_copro_surface_verte', label: "Surface d'espaces verts (m²)", group: 'La copropriété' },
    { name: 'address', label: 'Adresse complète', group: 'Adresse de la copropriété' },
    { name: 'extra_copro_acces', label: 'Accès / digicode / consignes', group: 'Adresse de la copropriété' },
    { name: 'extra_syndic_type', label: 'Type de syndic', group: 'Syndic' },
    { name: 'extra_syndic_cabinet', label: 'Cabinet / nom du syndic', group: 'Syndic' },
    { name: 'extra_syndic_gestionnaire', label: 'Gestionnaire de la copropriété', group: 'Syndic' },
    { name: 'extra_syndic_tel', label: 'Téléphone du syndic', group: 'Syndic' },
    { name: 'extra_syndic_email', label: 'E-mail du syndic', group: 'Syndic' },
    { name: 'extra_syndic_email_fact', label: 'E-mail de facturation', group: 'Syndic' },
    { name: 'extra_syndic_adresse', label: 'Adresse du syndic', group: 'Syndic' },
    { name: 'extra_copro_ag', label: 'Date de la prochaine assemblée générale', group: 'Conseil syndical' },
    { name: 'extra_cs_civilite', label: 'Civilité du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_nom', label: 'Nom du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_prenom', label: 'Prénom du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_fonction', label: 'Fonction du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_tel', label: 'Téléphone du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_mail', label: 'E-mail du contact', group: 'Conseil syndical' },
    { name: 'extra_cs_adresse', label: 'Adresse du contact', group: 'Conseil syndical' },
    { name: 'contract_number', label: 'N° de contrat', group: 'Contrat annuel' },
    { name: 'visits_per_year', label: "Nombre d'interventions par an", group: 'Contrat annuel' },
    { name: 'contract_started_on', label: 'Date initiale du contrat', group: 'Contrat annuel' },
    { name: 'contract_review_on', label: 'Date de révision du contrat', group: 'Contrat annuel' },
    { name: 'monthly_amount', label: 'Montant mensuel HT (€)', group: 'Contrat annuel' },
    { name: 'annual_amount', label: 'Montant annuel HT (€)', group: 'Contrat annuel' },
  ],
  entreprise: [
    { name: 'extra_ent_raison', label: 'Raison sociale', group: 'Société' },
    { name: 'extra_ent_enseigne', label: 'Nom commercial', group: 'Société' },
    { name: 'extra_ent_siren', label: 'SIREN', group: 'Société' },
    { name: 'extra_ent_siret', label: 'SIRET', group: 'Société' },
    { name: 'extra_ent_tva', label: 'N° de TVA intracommunautaire', group: 'Société' },
    { name: 'extra_ent_naf', label: 'Code NAF / APE', group: 'Société' },
    { name: 'extra_ent_effectif', label: 'Effectif', group: 'Société' },
    { name: 'extra_ent_site', label: 'Site internet', group: 'Société' },
    { name: 'address', label: 'Adresse du siège', group: 'Société' },
    { name: 'extra_entc_civilite', label: 'Civilité du contact', group: 'Contacts' },
    { name: 'extra_entc_nom', label: 'Nom du contact', group: 'Contacts' },
    { name: 'extra_entc_prenom', label: 'Prénom du contact', group: 'Contacts' },
    { name: 'extra_entc_fonction', label: 'Fonction du contact', group: 'Contacts' },
    { name: 'extra_entc_tel', label: 'Téléphone du contact', group: 'Contacts' },
    { name: 'extra_entc_mail', label: 'E-mail du contact', group: 'Contacts' },
    { name: 'extra_entc_adresse', label: 'Adresse du contact', group: 'Contacts' },
    { name: 'extra_ent_chantier_adresse', label: 'Adresse du chantier', group: 'Adresse du chantier' },
    { name: 'extra_ent_site_nom', label: 'Nom du contact sur place', group: 'Adresse du chantier' },
    { name: 'extra_ent_site_mail', label: 'E-mail du contact sur place', group: 'Adresse du chantier' },
    { name: 'contract_number', label: 'N° de contrat', group: 'Contrat annuel' },
    { name: 'visits_per_year', label: "Nombre d'interventions par an", group: 'Contrat annuel' },
    { name: 'contract_started_on', label: 'Date initiale du contrat', group: 'Contrat annuel' },
    { name: 'contract_review_on', label: 'Date de révision du contrat', group: 'Contrat annuel' },
    { name: 'monthly_amount', label: 'Montant mensuel HT (€)', group: 'Contrat annuel' },
    { name: 'annual_amount', label: 'Montant annuel HT (€)', group: 'Contrat annuel' },
  ],
  institution: [
    { name: 'extra_inst_nom', label: "Nom de l'organisme", group: 'Identité' },
    { name: 'address', label: "Adresse de l'établissement", group: 'Adresse' },
    { name: 'extra_inst_type', label: 'Nature', group: 'Identité' },
    { name: 'extra_inst_siret', label: 'SIRET', group: 'Identité' },
    { name: 'phone', label: 'Téléphone', group: 'Contact' },
    { name: 'email', label: 'E-mail', group: 'Contact' },
    { name: 'extra_inst_ref_civilite', label: 'Civilité du référent', group: 'Référent du service' },
    { name: 'extra_inst_ref_nom', label: 'Nom du référent', group: 'Référent du service' },
    { name: 'extra_inst_ref_prenom', label: 'Prénom du référent', group: 'Référent du service' },
    { name: 'extra_inst_ref_fonction', label: 'Fonction du référent', group: 'Référent du service' },
    { name: 'extra_inst_ref_tel', label: 'Téléphone du référent', group: 'Référent du service' },
    { name: 'extra_inst_ref_mail', label: 'E-mail du référent', group: 'Référent du service' },
    { name: 'extra_inst_fact_email', label: 'E-mail de facturation', group: 'Facturation' },
    { name: 'contract_number', label: 'N° de contrat', group: 'Contrat annuel' },
    { name: 'visits_per_year', label: "Nombre d'interventions par an", group: 'Contrat annuel' },
    { name: 'contract_started_on', label: 'Date initiale du contrat', group: 'Contrat annuel' },
    { name: 'contract_review_on', label: 'Date de révision du contrat', group: 'Contrat annuel' },
    { name: 'monthly_amount', label: 'Montant mensuel HT (€)', group: 'Contrat annuel' },
    { name: 'annual_amount', label: 'Montant annuel HT (€)', group: 'Contrat annuel' },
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
    copropriete: ['name', 'address'],
    entreprise: ['extra_ent_raison', 'address'],
    institution: ['extra_inst_nom', 'address'],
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
