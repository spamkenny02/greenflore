export interface ChecklistItem {
  label: string;
  done: boolean;
}

export type ClientKind = 'particulier' | 'entreprise' | 'copropriete' | 'institution';

export interface Client {
  id: number;
  name: string;
  display_name: string | null;
  company: string | null;
  kind: ClientKind;
  email: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  notes: string | null;
  reference: string | null;
  contract_number: string | null;
  contract_started_on: string | null;
  contract_last_on: string | null;
  sap_status: string | null;
  visits_per_year: number | null;
  estimated_minutes: number | null;
  monthly_amount_cents: number | null;
  annual_amount_cents: number | null;
  contract_review_on: string | null;
  signed_on: string | null;
  remarks: string | null;
  contact_name: string | null;
  contact_role: string | null;
  contact_address: string | null;
  extra: string;
  created_at: string;
  updated_at: string;
  intervention_count?: number;
  contact_count?: number;
}

export interface ClientInput {
  name: string;
  displayName: string | null;
  company: string | null;
  kind: ClientKind;
  email: string | null;
  phone: string | null;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  notes: string | null;
  reference: string | null;
  contractNumber: string | null;
  contractStartedOn: string | null;
  contractLastOn: string | null;
  sapStatus: string | null;
  visitsPerYear: number | null;
  estimatedMinutes: number | null;
  monthlyAmountCents: number | null;
  annualAmountCents: number | null;
  contractReviewOn: string | null;
  signedOn: string | null;
  remarks: string | null;
  contactName: string | null;
  contactRole: string | null;
  contactAddress: string | null;
  extra?: Record<string, string | boolean>;
}

export type ClientExtra = Record<string, string | boolean>;

export interface ClientContact {
  id: number;
  client_id: number;
  name: string;
  role: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientContactInput {
  name: string;
  role: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
}

// ---------------------------------------------------------------------------
// Fiche d'intervention configurable
// ---------------------------------------------------------------------------

export type SheetFieldType =
  | 'checkbox'
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'time';

export interface SheetField {
  id: string;
  type: SheetFieldType;
  label: string;
  placeholder: string;
}

export interface SheetSection {
  id: string;
  title: string;
  description: string;
  fields: SheetField[];
}

export interface SheetConfig {
  /** Cases proposées dans « Détail de l'intervention ». */
  workTypes: string[];
  /** Rubriques libres ajoutées au formulaire et à la fiche imprimée. */
  sections: SheetSection[];
}

export type CustomFieldValue = string | boolean;
export type CustomFields = Record<string, CustomFieldValue>;

export const EMPLOYEE_FUNCTIONS = [
  'administrateur',
  'conducteur_travaux',
  'chef_equipe',
  'ouvrier',
  'apprenti',
  'autre',
] as const;
export type EmployeeFunction = (typeof EMPLOYEE_FUNCTIONS)[number];

export const LICENSE_CATEGORIES = [
  'B',
  'B1',
  'B96',
  'BE',
  'C',
  'C1',
  'CE',
  'C1E',
  'D',
  'DE',
  'D1',
  'D1E',
] as const;
export type LicenseCategory = (typeof LICENSE_CATEGORIES)[number];

/** 20 teintes de cartes / vignettes collaborateurs. */
export const EMPLOYEE_TONES = [
  { value: 0, label: 'Jaune vif', hex: '#ffe066', border: '#e0b600' },
  { value: 1, label: 'Corail', hex: '#ff8a80', border: '#d64b3c' },
  { value: 2, label: 'Vert vif', hex: '#8ce99a', border: '#40b35a' },
  { value: 3, label: 'Bleu vif', hex: '#74c0fc', border: '#2d86d6' },
  { value: 4, label: 'Violet vif', hex: '#d0bfff', border: '#9163e0' },
  { value: 5, label: 'Orange vif', hex: '#ffb74d', border: '#e07b00' },
  { value: 6, label: 'Rose vif', hex: '#ff8fbe', border: '#db4c8e' },
  { value: 7, label: 'Turquoise', hex: '#64dfdf', border: '#22afaf' },
  { value: 8, label: 'Citron vert', hex: '#c0eb75', border: '#87b829' },
  { value: 9, label: 'Saumon', hex: '#ffab91', border: '#e06a42' },
  { value: 10, label: 'Lavande', hex: '#b197fc', border: '#7a5ad6' },
  { value: 11, label: 'Menthe', hex: '#63e6be', border: '#22b58c' },
  { value: 12, label: 'Ciel', hex: '#91d8ff', border: '#3f9cd6' },
  { value: 13, label: 'Pêche', hex: '#ffc078', border: '#e08a33' },
  { value: 14, label: 'Fuchsia', hex: '#f783ac', border: '#cf3e78' },
  { value: 15, label: 'Lime', hex: '#a9e34b', border: '#72a818' },
  { value: 16, label: 'Azur', hex: '#748ffc', border: '#4263d6' },
  { value: 17, label: 'Abricot', hex: '#ffd8a8', border: '#e0a45c' },
  { value: 18, label: 'Magenta', hex: '#da77f2', border: '#a83dc9' },
  { value: 19, label: 'Émeraude', hex: '#51cf66', border: '#269e3c' },
] as const;

export interface Employee {
  id: number;
  name: string;
  first_name: string | null;
  last_name: string | null;
  tone: number;
  active: boolean;
  license_categories: LicenseCategory[];
  license_number: string | null;
  email_pro: string | null;
  email_personal: string | null;
  function: EmployeeFunction;
  function_other: string | null;
  manager_id: number | null;
  manager_name?: string | null;
  user_id: number | null;
  user_username?: string | null;
  photo: string | null;
  show_on_report: boolean;
  google_calendar_id: string | null;
  google_calendar_sync: boolean;
  can_schedule: boolean;
  can_fill_report: boolean;
  can_send_client_email: boolean;
  can_drive: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmployeeInput {
  firstName: string;
  lastName: string;
  tone: number;
  active: boolean;
  licenseCategories: LicenseCategory[];
  licenseNumber: string | null;
  emailPro: string | null;
  emailPersonal: string | null;
  function: EmployeeFunction;
  functionOther: string | null;
  managerId: number | null;
  userId: number | null;
  showOnReport?: boolean;
  googleCalendarId?: string | null;
  googleCalendarSync?: boolean;
  canSchedule: boolean;
  canFillReport: boolean;
  canSendClientEmail: boolean;
  canDrive: boolean;
}

export const VEHICLE_TYPES = ['VL', 'fourgonnette', 'fourgon', 'benne', 'PL'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export interface Vehicle {
  id: number;
  type: VehicleType;
  model: string;
  registration: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleInput {
  type: VehicleType;
  model: string;
  registration: string;
  active: boolean;
}

export const PLANNING_BLOCK_TYPES = [
  'indisponibilite',
  'deplacement',
  'formation',
  'fournitures',
  'autre',
] as const;
export type PlanningBlockType = (typeof PLANNING_BLOCK_TYPES)[number];

export interface PlanningBlock {
  id: number;
  employee_id: number | null;
  employee_name?: string | null;
  type: PlanningBlockType;
  title: string;
  starts_at: string;
  ends_at: string;
  notes: string | null;
  reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanningBlockInput {
  employeeId: number | null;
  type: PlanningBlockType;
  title: string;
  startsAt: string;
  endsAt: string;
  notes: string | null;
  reason: string | null;
}

export const USER_ROLES = ['admin', 'editor', 'viewer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: number;
  username: string;
  role: UserRole;
  can_send_client_email: boolean;
  can_write_report: boolean;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserRecord extends User {
  password_hash: string;
}

export interface UserInput {
  username: string;
  role: UserRole;
  canSendClientEmail: boolean;
  canWriteReport: boolean;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Compte rendu de visite (assistant 4 étapes)
// ---------------------------------------------------------------------------

export const REPORT_KINDS = ['Résidence', 'Société', 'Particulier', 'Institution'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_STATES = ['Bon', 'Moyen', 'Dégradé', 'Critique'] as const;
export type ReportStateRating = (typeof REPORT_STATES)[number];

export const REPORT_TYPES = [
  'Jardin', 'Pelouse', 'Arbre', 'Haie taillée', 'Haie vive', 'Massif',
  'Friche', 'Sous-bois', 'Circulation', 'Stationnement', 'Autre',
] as const;

export const REPORT_PROBLEM_GROUPS: Record<string, string[]> = {
  Pelouse: ['En mauvais état', 'Pas tondu', 'Avec beaucoup de mousse', "Avec beaucoup d'adventices"],
  Arbre: [
    'Arbre à élaguer', 'Arbre inquiétant', 'Arbre à surveiller', 'Arbre mort',
    'Arbre malade', 'Présence de gui', 'Présence de nids de chenilles processionnaires',
    'Attaque parasitaire',
  ],
  Haie: [
    'À tailler', 'À réduire', 'Malade', 'En mauvais état',
    'Avec des plantes malades', 'Avec des plantes mortes', "Manque d'arrosage",
  ],
  Massif: [
    'Non taillé', 'Non désherbé', 'Manque de nourriture', "Manque d'arrosage",
    'Présence de maladies et/ou parasites', 'Absence de paillis', 'Paillis à renouveler',
  ],
  Friche: ['Non maîtrisée', 'Trop abandonnée', 'Présence de gros ligneux'],
  'Sous-bois': ['Non maîtrisé', 'Mal entretenu', 'Pas praticable'],
  Circulation: [
    'Non nettoyé', 'Recouvert de feuilles', "Présence d'adventices",
    "Présence de trous et d'instabilité",
  ],
};

export const REPORT_PROPOSAL_PRIORITIES = ['Urgent', 'Court terme', 'Moyen terme', 'Confort'] as const;
export const REPORT_PROPOSAL_ACTIONS = [
  'Proposer un devis', 'Reprendre la prestation', 'Refaire la prestation', 'Autre',
] as const;
export const REPORT_DEMANDEURS = {
  Résidence: [
    'Le syndic de copropriété', 'Le conseil syndical', 'La société greenflore',
    'Un copropriétaire', 'Le gardien / responsable du site', 'Autre',
  ],
  Société: [
    'Le dirigeant / gérant', 'Le responsable du site', 'Le service des services généraux',
    'La société greenflore', 'Autre',
  ],
  Particulier: [
    'Le propriétaire', 'Le locataire', 'La société greenflore',
    'Un membre de la famille', 'Autre',
  ],
  Institution: [
    'La collectivité / la mairie', 'Le service concerné', 'La société greenflore',
    'Un élu / un responsable de service', 'Autre',
  ],
} as const;

export interface VisitReportInfo {
  kind: ReportKind;
  date: string;
  heure: string;
  visiteur: string;
  client: string;
  syndic: string;
  syndicContact: string;
  syndicFonction: string;
  syndicTel: string;
  syndicMail: string;
  siteNom: string;
  siteFonction: string;
  siteTel: string;
  siteMail: string;
  contact: string;
  adresse: string;
  surface: string;
  surfaceNR: boolean;
  demandeurs: string[];
  demandeurAutre: string;
  meteo: string;
  acces: string;
  objet: string;
  instNature: string;
  instService: string;
  instSiret: string;
  instRefNom: string;
  instRefFonction: string;
  instRefTel: string;
  instRefMail: string;
}

export interface VisitReportPhoto {
  id: number;
  report_id: number;
  zone_id: string;
  filename: string;
  original_name: string;
  mime: string;
  size: number;
  caption: string;
  created_at: string;
  url: string;
}

export interface VisitReportZone {
  id: string;
  nom: string;
  type: string;
  etat: string;
  probs: string[];
  probAutre: string;
  typeAutre: string;
  obs: string;
  photos: VisitReportPhoto[];
}

export interface VisitReportProposal {
  id: string;
  titre: string;
  zone: string;
  prio: string;
  delai: string;
  actions: string[];
  actionAutre: string;
  desc: string;
}

export interface VisitReportState {
  step: number;
  info: VisitReportInfo;
  zones: VisitReportZone[];
  props: VisitReportProposal[];
  synth: string;
  suite: string;
  to: string;
}

export interface VisitReport {
  id: number;
  client_id: number | null;
  state: string;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export function blankVisitReportState(visiteur = ''): VisitReportState {
  return {
    step: 0,
    info: {
      kind: 'Résidence',
      date: new Date().toISOString().slice(0, 10),
      heure: '',
      visiteur,
      client: '',
      syndic: '',
      syndicContact: '',
      syndicFonction: '',
      syndicTel: '',
      syndicMail: '',
      siteNom: '',
      siteFonction: '',
      siteTel: '',
      siteMail: '',
      contact: '',
      adresse: '',
      surface: '',
      surfaceNR: true,
      demandeurs: [],
      demandeurAutre: '',
      meteo: '',
      acces: '',
      objet: '',
      instNature: '',
      instService: '',
      instSiret: '',
      instRefNom: '',
      instRefFonction: '',
      instRefTel: '',
      instRefMail: '',
    },
    zones: [],
    props: [],
    synth: '',
    suite: '',
    to: '',
  };
}

export const INTERVENTION_STATUSES = ['planned', 'done', 'cancelled'] as const;
export type InterventionStatus = (typeof INTERVENTION_STATUSES)[number];

export const INTERVENTION_PHASES = ['premier', 'suite', 'fin'] as const;
export type InterventionPhase = (typeof INTERVENTION_PHASES)[number];

export type BillingStatus = 'none' | 'to_invoice' | 'paid';

export interface InterventionPhoto {
  id: number;
  intervention_id: number;
  filename: string;
  original_name: string;
  mime: string;
  size: number;
  created_at: string;
}

export interface Intervention {
  id: number;
  client_id: number;
  template_id: number | null;
  title: string;
  scheduled_at: string;
  duration_min: number;
  status: InterventionStatus;
  address: string | null;
  notes: string | null;
  checklist: ChecklistItem[];
  custom_fields: CustomFields;
  phase: InterventionPhase;
  arrival_time: string | null;
  departure_time: string | null;
  workers: string | null;
  description: string | null;
  observations: string | null;
  done_at: string | null;
  done_on: string | null;
  responsible_name: string | null;
  responsible_signature: string | null;
  client_signature: string | null;
  assigned_employee_id: number | null;
  assigned_employee_name: string | null;
  objective: string | null;
  billing_status: BillingStatus;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  client_name: string;
  client_company: string | null;
}

export interface InterventionInput {
  clientId: number;
  templateId: number | null;
  title: string;
  scheduledAt: string;
  durationMin: number;
  address: string | null;
  notes: string | null;
  checklist: ChecklistItem[];
  customFields: CustomFields;
  phase: InterventionPhase;
  arrivalTime: string | null;
  departureTime: string | null;
  workers: string | null;
  description: string | null;
  observations: string | null;
  doneAt: string | null;
  doneOn: string | null;
  responsibleName: string | null;
  responsibleSignature: string | null;
  clientSignature: string | null;
  assignedEmployeeId: number | null;
  objective: string | null;
}

export interface AuditEntry {
  id: number;
  actor: string;
  action: string;
  details: string | null;
  created_at: string;
}
