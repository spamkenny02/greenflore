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
}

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
  active: boolean;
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
