import type { AppContext } from '../context.js';
import type {
  Client,
  ChecklistItem,
  ClientContactInput,
  ClientExtra,
  CustomFields,
  Employee,
  EmployeeInput,
  Intervention,
  InterventionInput,
  InterventionPhase,
  InterventionStatus,
  LicenseCategory,
  PlanningBlockInput,
  SheetConfig,
  ClientInput,
  VehicleInput,
} from '../types.js';
import { LICENSE_CATEGORIES } from '../types.js';
import { customFieldToInput } from '../util/custom-fields.js';
import {
  centsToInput,
  parseIntOrNull,
  parseAmountToCents,
  parseFlexibleDate,
} from '../util/data.js';
import { parseDateTimeInput, toDateTimeInput } from '../util/dates.js';
import { lines } from '../util/text.js';
import { isClientKind } from '../util/client-kind.js';
import {
  clientContactInputSchema,
  clientInputSchema,
  employeeInputSchema,
  interventionInputSchema,
  planningBlockInputSchema,
  vehicleInputSchema,
  zodErrors,
} from '../validation.js';

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === 'string' ? value.trim() : '';
}

function bool(body: Record<string, unknown>, key: string): boolean {
  const value = body[key];
  return value === 'on' || value === '1' || value === 'true';
}

function toInt(value: string): number | null {
  if (!/^-?\d+$/.test(value)) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function toArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return typeof value === 'string' ? [value] : [];
}

/** Ramène les erreurs de type « checklist.0.label » sur le champ checklist. */
function collapseChecklistErrors(errors: Record<string, string>): Record<string, string> {
  const result = { ...errors };
  for (const key of Object.keys(result)) {
    if (!key.startsWith('checklist.')) continue;
    if (!result.checklist) result.checklist = result[key]!;
    delete result[key];
  }
  return result;
}

export interface ParseResult<T, I> {
  values: T;
  input?: I;
  errors: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

/** Cases à cocher du formulaire client spécifique au type (préfixe `extra_`). */
const CLIENT_EXTRA_FLAGS = new Set([
  'part_lieu_diff',
  'contrat_annuel',
  'ent_site_diff',
  'ent_bon',
]);

function parseClientExtra(raw: string | null | undefined): ClientExtra {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: ClientExtra = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' || typeof value === 'boolean') result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

export interface ClientFormValues {
  kind: string;
  name: string;
  displayName: string;
  company: string;
  reference: string;
  contractNumber: string;
  sapStatus: string;
  visitsPerYear: string;
  estimatedMinutes: string;
  monthlyAmount: string;
  annualAmount: string;
  contractStartedOn: string;
  contractLastOn: string;
  contractReviewOn: string;
  signedOn: string;
  address: string;
  postalCode: string;
  city: string;
  contactName: string;
  contactRole: string;
  contactAddress: string;
  email: string;
  phone: string;
  notes: string;
  remarks: string;
  extra: ClientExtra;
}

export function emptyClientForm(): ClientFormValues {
  return {
    kind: 'particulier',
    name: '',
    displayName: '',
    company: '',
    reference: '',
    contractNumber: '',
    sapStatus: '',
    visitsPerYear: '',
    estimatedMinutes: '',
    monthlyAmount: '',
    annualAmount: '',
    contractStartedOn: '',
    contractLastOn: '',
    contractReviewOn: '',
    signedOn: '',
    address: '',
    postalCode: '',
    city: '',
    contactName: '',
    contactRole: '',
    contactAddress: '',
    email: '',
    phone: '',
    notes: '',
    remarks: '',
    extra: {},
  };
}

export function clientFormValues(client: Client): ClientFormValues {
  return {
    kind: client.kind,
    name: client.name,
    displayName: client.display_name ?? '',
    company: client.company ?? '',
    reference: client.reference ?? '',
    contractNumber: client.contract_number ?? '',
    sapStatus: client.sap_status ?? '',
    visitsPerYear:
      client.visits_per_year === null || client.visits_per_year === undefined
        ? ''
        : String(client.visits_per_year),
    estimatedMinutes:
      client.estimated_minutes === null || client.estimated_minutes === undefined
        ? ''
        : String(client.estimated_minutes),
    monthlyAmount: centsToInput(client.monthly_amount_cents),
    annualAmount: centsToInput(client.annual_amount_cents),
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
    email: client.email ?? '',
    phone: client.phone ?? '',
    notes: client.notes ?? '',
    remarks: client.remarks ?? '',
    extra: parseClientExtra(client.extra),
  };
}

export function parseClientForm(
  body: Record<string, unknown>,
  requiredFields: string[] = [],
): ParseResult<ClientFormValues, ClientInput> {
  const kindValue = text(body, 'kind');
  const extra: ClientExtra = {};
  for (const [key, value] of Object.entries(body)) {
    if (!key.startsWith('extra_')) continue;
    const field = key.slice('extra_'.length);
    if (!/^[a-z0-9_]{1,60}$/.test(field)) continue;
    extra[field] = CLIENT_EXTRA_FLAGS.has(field)
      ? value === 'on' || value === true
      : typeof value === 'string'
        ? value.trim().slice(0, 1000)
        : '';
  }
  const values: ClientFormValues = {
    kind: isClientKind(kindValue) ? kindValue : 'particulier',
    name: text(body, 'name'),
    displayName: text(body, 'display_name'),
    company: text(body, 'company'),
    reference: text(body, 'reference'),
    contractNumber: text(body, 'contract_number'),
    sapStatus: text(body, 'sap_status'),
    visitsPerYear: text(body, 'visits_per_year'),
    estimatedMinutes: text(body, 'estimated_minutes'),
    monthlyAmount: text(body, 'monthly_amount'),
    annualAmount: text(body, 'annual_amount'),
    contractStartedOn: text(body, 'contract_started_on'),
    contractLastOn: text(body, 'contract_last_on'),
    contractReviewOn: text(body, 'contract_review_on'),
    signedOn: text(body, 'signed_on'),
    address: text(body, 'address'),
    postalCode: text(body, 'postal_code'),
    city: text(body, 'city'),
    contactName: text(body, 'contact_name'),
    contactRole: text(body, 'contact_role'),
    contactAddress: text(body, 'contact_address'),
    email: text(body, 'email'),
    phone: text(body, 'phone'),
    notes: text(body, 'notes'),
    remarks: text(body, 'remarks'),
    extra,
  };

  // Les champs « Nom du client » et « Société » ne sont plus saisis dans
  // l'identité commune : le nom principal en base est déduit du champ métier
  // du type choisi (raison sociale, nom de l'organisme, etc.).
  if (!values.name && (values.kind === 'entreprise' || values.kind === 'institution')) {
    const source = values.kind === 'entreprise' ? extra.ent_raison : extra.inst_nom;
    values.name =
      (typeof source === 'string' ? source.trim() : '') ||
      values.displayName ||
      (values.kind === 'entreprise' ? 'Entreprise sans nom' : 'Institution sans nom');
  }

  const errors: Record<string, string> = {};

  const visitsPerYear = values.visitsPerYear ? parseIntOrNull(values.visitsPerYear) : null;
  if (values.visitsPerYear && visitsPerYear === null) {
    errors.visitsPerYear = 'Nombre de visites par an invalide.';
  }

  const estimatedMinutes = values.estimatedMinutes
    ? parseIntOrNull(values.estimatedMinutes)
    : null;
  if (values.estimatedMinutes && estimatedMinutes === null) {
    errors.estimatedMinutes = 'Temps estimé invalide (minutes).';
  }

  const monthlyAmountCents = parseAmountToCents(values.monthlyAmount);
  if (values.monthlyAmount && monthlyAmountCents === null) {
    errors.monthlyAmount = 'Montant invalide (ex : 149,00).';
  }

  const annualAmountCents = parseAmountToCents(values.annualAmount);
  if (values.annualAmount && annualAmountCents === null) {
    errors.annualAmount = 'Montant invalide (ex : 1 192,00).';
  }

  const dates = {
    contractStartedOn: values.contractStartedOn
      ? parseFlexibleDate(values.contractStartedOn)
      : null,
    contractLastOn: values.contractLastOn ? parseFlexibleDate(values.contractLastOn) : null,
    contractReviewOn: values.contractReviewOn
      ? parseFlexibleDate(values.contractReviewOn)
      : null,
    signedOn: values.signedOn ? parseFlexibleDate(values.signedOn) : null,
  } as const;

  for (const [key, original] of [
    ['contractStartedOn', values.contractStartedOn],
    ['contractLastOn', values.contractLastOn],
    ['contractReviewOn', values.contractReviewOn],
    ['signedOn', values.signedOn],
  ] as const) {
    if (original && !dates[key]) errors[key] = 'Date invalide (JJ/MM/AAAA ou AAAA-MM-JJ).';
  }

  // Champs obligatoires configurés par l'administration (par type de client).
  for (const field of requiredFields) {
    // Contacts du conseil syndical : obligation identique pour chaque contact affiché.
    const contactMatch = field.match(/^extra_(cs|entc|instc)_(.+)$/);
    if (contactMatch) {
      const [, prefix, suffix] = contactMatch;
      const filled = Array.from({ length: 6 }, (_, i) =>
        values.extra[`${prefix}${i + 1}_${suffix}`],
      ).some((v) => v !== undefined && v !== '');
      if (!filled) errors[`extra_${prefix}1_${suffix}`] = 'Champ obligatoire.';
      continue;
    }
    const value = field.startsWith('extra_')
      ? values.extra[field.slice('extra_'.length)]
      : body[field];
    if (value === undefined || value === null || value === '' || value === false) {
      errors[field] = 'Champ obligatoire.';
    }
  }
  if (!values.name) values.name = values.displayName || 'Client sans nom';

  if (Object.keys(errors).length > 0) return { values, errors };

  const parsed = clientInputSchema.safeParse({
    name: values.name,
    displayName: values.displayName,
    company: values.company,
    kind: values.kind,
    email: values.email,
    phone: values.phone,
    address: values.address,
    postalCode: values.postalCode,
    city: values.city,
    notes: values.notes,
    reference: values.reference,
    contractNumber: values.contractNumber,
    contractStartedOn: dates.contractStartedOn,
    contractLastOn: dates.contractLastOn,
    sapStatus: values.sapStatus,
    visitsPerYear,
    estimatedMinutes,
    monthlyAmountCents,
    annualAmountCents,
    contractReviewOn: dates.contractReviewOn,
    signedOn: dates.signedOn,
    remarks: values.remarks,
    contactName: values.contactName,
    contactRole: values.contactRole,
    contactAddress: values.contactAddress,
    extra: values.extra,
  });

  if (!parsed.success) {
    const zodFieldErrors = zodErrors(parsed.error);
    if (zodFieldErrors.monthlyAmountCents) {
      zodFieldErrors.monthlyAmount = zodFieldErrors.monthlyAmountCents;
      delete zodFieldErrors.monthlyAmountCents;
    }
    if (zodFieldErrors.annualAmountCents) {
      zodFieldErrors.annualAmount = zodFieldErrors.annualAmountCents;
      delete zodFieldErrors.annualAmountCents;
    }
    return { values, errors: zodFieldErrors };
  }

  return {
    values,
    errors: {},
    input: {
      name: parsed.data.name,
      displayName: parsed.data.displayName ?? null,
      company: parsed.data.company ?? null,
      kind: parsed.data.kind,
      email: parsed.data.email ?? null,
      phone: parsed.data.phone ?? null,
      address: parsed.data.address ?? null,
      postalCode: parsed.data.postalCode ?? null,
      city: parsed.data.city ?? null,
      notes: parsed.data.notes ?? null,
      reference: parsed.data.reference ?? null,
      contractNumber: parsed.data.contractNumber ?? null,
      contractStartedOn: parsed.data.contractStartedOn ?? null,
      contractLastOn: parsed.data.contractLastOn ?? null,
      sapStatus: parsed.data.sapStatus ?? null,
      visitsPerYear: parsed.data.visitsPerYear,
      estimatedMinutes: parsed.data.estimatedMinutes,
      monthlyAmountCents: parsed.data.monthlyAmountCents,
      annualAmountCents: parsed.data.annualAmountCents,
      contractReviewOn: parsed.data.contractReviewOn ?? null,
      signedOn: parsed.data.signedOn ?? null,
      remarks: parsed.data.remarks ?? null,
      contactName: parsed.data.contactName ?? null,
      contactRole: parsed.data.contactRole ?? null,
      contactAddress: parsed.data.contactAddress ?? null,
      extra: parsed.data.extra,
    },
  };
}

// ---------------------------------------------------------------------------
// Contacts supplémentaires d'un client
// ---------------------------------------------------------------------------

export interface ContactFormValues {
  name: string;
  role: string;
  address: string;
  phone: string;
  email: string;
}

export function emptyContactForm(): ContactFormValues {
  return { name: '', role: '', address: '', phone: '', email: '' };
}

export function parseContactForm(
  body: Record<string, unknown>,
): ParseResult<ContactFormValues, ClientContactInput> {
  const values: ContactFormValues = {
    name: text(body, 'name'),
    role: text(body, 'role'),
    address: text(body, 'address'),
    phone: text(body, 'phone'),
    email: text(body, 'email'),
  };

  const parsed = clientContactInputSchema.safeParse(values);
  if (!parsed.success) {
    return { values, errors: zodErrors(parsed.error) };
  }

  return {
    values,
    errors: {},
    input: {
      name: parsed.data.name,
      role: parsed.data.role ?? null,
      address: parsed.data.address ?? null,
      phone: parsed.data.phone ?? null,
      email: parsed.data.email ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Interventions
// ---------------------------------------------------------------------------

export interface InterventionFormValues {
  clientId: string;
  clientSearch: string;
  title: string;
  scheduledAt: string;
  durationMin: string;
  phase: string;
  arrivalTime: string;
  departureTime: string;
  workers: string[];
  otherWorkers: string;
  address: string;
  workTypes: string[];
  otherWorkTypes: string;
  customFields: Record<string, string>;
  description: string;
  observations: string;
  doneAt: string;
  doneOn: string;
  responsibleName: string;
  responsibleSignature: string;
  clientSignature: string;
  assignedEmployeeId: string;
  objective: string;
  notes: string;
  phone?: string;
  email?: string;
}

export function emptyInterventionForm(defaults: {
  scheduledAt: string;
  durationMin: number;
}): InterventionFormValues {
  return {
    clientId: '',
    clientSearch: '',
    title: '',
    scheduledAt: defaults.scheduledAt,
    durationMin: String(defaults.durationMin),
    phase: 'premier',
    arrivalTime: '',
    departureTime: '',
    workers: [],
    otherWorkers: '',
    address: '',
    workTypes: [],
    otherWorkTypes: '',
    customFields: {},
    description: '',
    observations: '',
    doneAt: '',
    doneOn: '',
    responsibleName: '',
    responsibleSignature: '',
    clientSignature: '',
    assignedEmployeeId: '',
    objective: '',
    notes: '',
  };
}

export function interventionFormValues(
  intervention: Intervention,
  timezone: string,
  workTypes: readonly string[],
  employeeNames: readonly string[] = [],
): InterventionFormValues {
  const workerParts = (intervention.workers ?? '')
    .split(/[,;/]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const workers: string[] = [];
  const otherWorkers: string[] = [];
  for (const part of workerParts) {
    const employee = employeeNames.find(
      (name) => name.toLowerCase() === part.toLowerCase(),
    );
    if (employee) {
      if (!workers.includes(employee)) workers.push(employee);
    } else {
      otherWorkers.push(part);
    }
  }

  return {
    clientId: String(intervention.client_id),
    clientSearch: intervention.client_name,
    title: intervention.title,
    scheduledAt: toDateTimeInput(intervention.scheduled_at, timezone),
    durationMin: String(intervention.duration_min),
    phase: intervention.phase,
    arrivalTime: intervention.arrival_time ?? '',
    departureTime: intervention.departure_time ?? '',
    workers,
    otherWorkers: otherWorkers.join(', '),
    address: intervention.address ?? '',
    workTypes: intervention.checklist
      .map((item) => item.label)
      .filter((label) => workTypes.includes(label)),
    otherWorkTypes: intervention.checklist
      .map((item) => item.label)
      .filter((label) => !workTypes.includes(label))
      .join('\n'),
    customFields: Object.fromEntries(
      Object.entries(intervention.custom_fields).map(([key, value]) => [
        key,
        customFieldToInput(value),
      ]),
    ),
    description: intervention.description ?? '',
    observations: intervention.observations ?? '',
    doneAt: intervention.done_at ?? '',
    doneOn: intervention.done_on ?? '',
    responsibleName: intervention.responsible_name ?? '',
    responsibleSignature: intervention.responsible_signature ?? '',
    clientSignature: intervention.client_signature ?? '',
    assignedEmployeeId: intervention.assigned_employee_id
      ? String(intervention.assigned_employee_id)
      : '',
    objective: intervention.objective ?? '',
    notes: intervention.notes ?? '',
  };
}

function customFieldsFromBody(
  body: Record<string, unknown>,
  sheetConfig: SheetConfig,
): { values: Record<string, string>; parsed: CustomFields } {
  const values: Record<string, string> = {};
  const parsed: CustomFields = {};

  for (const section of sheetConfig.sections) {
    for (const field of section.fields) {
      const raw = body[`custom_${field.id}`];
      if (field.type === 'checkbox') {
        const checked = raw === 'on' || raw === '1' || raw === 'true';
        values[field.id] = checked ? 'on' : '';
        parsed[field.id] = checked;
      } else {
        const value = typeof raw === 'string' ? raw.trim() : '';
        values[field.id] = value;
        parsed[field.id] = value;
      }
    }
  }

  return { values, parsed };
}

export function parseInterventionForm(
  body: Record<string, unknown>,
  timezone: string,
  sheetConfig: SheetConfig,
  ctx?: AppContext,
): ParseResult<InterventionFormValues, InterventionInput> {
  const custom = customFieldsFromBody(body, sheetConfig);
  const values: InterventionFormValues = {
    clientId: text(body, 'client_id'),
    clientSearch: text(body, 'client_search'),
    title: text(body, 'title'),
    scheduledAt: text(body, 'scheduled_at'),
    durationMin: text(body, 'duration_min'),
    phase: text(body, 'phase'),
    arrivalTime: text(body, 'arrival_time'),
    departureTime: text(body, 'departure_time'),
    workers: [...new Set(toArray(body.workers))],
    otherWorkers: text(body, 'other_workers'),
    address: text(body, 'address'),
    workTypes: [...new Set(toArray(body.work_types))].filter((label) =>
      sheetConfig.workTypes.includes(label),
    ),
    otherWorkTypes:
      typeof body.other_work_types === 'string' ? body.other_work_types : '',
    customFields: custom.values,
    description: text(body, 'description'),
    observations: text(body, 'observations'),
    doneAt: text(body, 'done_at'),
    doneOn: text(body, 'done_on'),
    responsibleName: text(body, 'responsible_name'),
    responsibleSignature: typeof body.responsible_signature === 'string'
      ? body.responsible_signature
      : '',
    clientSignature:
      typeof body.client_signature === 'string' ? body.client_signature : '',
    assignedEmployeeId: text(body, 'assigned_employee_id'),
    objective: text(body, 'objective'),
    notes: text(body, 'notes'),
  };

  const errors: Record<string, string> = {};
  const clientId = toInt(values.clientId);
  const durationMin = toInt(values.durationMin);
  const assignedEmployeeId = values.assignedEmployeeId
    ? toInt(values.assignedEmployeeId)
    : null;
  const scheduledAt = parseDateTimeInput(values.scheduledAt, timezone);
  const phase: InterventionPhase =
    values.phase === 'suite' || values.phase === 'fin' ? values.phase : 'premier';
  const doneOn = values.doneOn ? parseFlexibleDate(values.doneOn) : null;

  if (clientId === null) errors.clientId = 'Sélectionne un client dans la liste.';
  if (values.assignedEmployeeId && assignedEmployeeId === null) {
    errors.assignedEmployeeId = 'Salarié invalide.';
  }
  if (durationMin === null) errors.durationMin = 'Durée invalide (nombre de minutes attendu).';
  if (!scheduledAt) errors.scheduledAt = 'Date et heure invalides.';
  if (values.doneOn && !doneOn) errors.doneOn = 'Date invalide (JJ/MM/AAAA ou AAAA-MM-JJ).';

  if (Object.keys(errors).length > 0) return { values, errors };

  const checklist: ChecklistItem[] = [
    ...new Set([...values.workTypes, ...lines(values.otherWorkTypes)]),
  ].map((label) => ({ label, done: false }));

  const workersText = [
    ...values.workers,
    ...values.otherWorkers
      .split(/[,;\n]/)
      .map((part) => part.trim())
      .filter(Boolean),
  ].join(', ');

  // Par défaut, le responsable du bon est le collaborateur « Responsable »
  // de la carte de planification (s'il peut rédiger un bon).
  if (!values.responsibleName && assignedEmployeeId && ctx) {
    const assigned = ctx.employees.get(assignedEmployeeId);
    if (assigned && assigned.active && assigned.can_fill_report) {
      values.responsibleName = assigned.name;
      body.responsible_name = assigned.name;
    }
  }

  // Téléphone / e-mail du client (saisie libre ou préremplis par l'autocomplétion).
  values.phone = text(body, 'phone');
  values.email = text(body, 'email');

  const parsed = interventionInputSchema.safeParse({
    clientId,
    templateId: null,
    title: values.title,
    scheduledAt,
    durationMin,
    address: values.address || null,
    notes: values.notes || null,
    checklist,
    customFields: custom.parsed,
    phase,
    arrivalTime: values.arrivalTime || null,
    departureTime: values.departureTime || null,
    workers: workersText || null,
    description: values.description || null,
    observations: values.observations || null,
    doneAt: values.doneAt || null,
    doneOn,
    responsibleName: values.responsibleName || null,
    responsibleSignature: values.responsibleSignature || null,
    clientSignature: values.clientSignature || null,
    assignedEmployeeId,
    objective: values.objective || null,
  });

  if (!parsed.success) {
    return { values, errors: collapseChecklistErrors(zodErrors(parsed.error)) };
  }

  return {
    values,
    errors: {},
    input: {
      clientId: parsed.data.clientId,
      templateId: parsed.data.templateId,
      title: parsed.data.title,
      scheduledAt: parsed.data.scheduledAt,
      durationMin: parsed.data.durationMin,
      address: parsed.data.address ?? null,
      notes: parsed.data.notes ?? null,
      checklist: parsed.data.checklist,
      customFields: parsed.data.customFields,
      phase: parsed.data.phase,
      arrivalTime: parsed.data.arrivalTime ?? null,
      departureTime: parsed.data.departureTime ?? null,
      workers: parsed.data.workers ?? null,
      description: parsed.data.description ?? null,
      observations: parsed.data.observations ?? null,
      doneAt: parsed.data.doneAt ?? null,
      doneOn: parsed.data.doneOn ?? null,
      responsibleName: parsed.data.responsibleName ?? null,
      responsibleSignature: parsed.data.responsibleSignature ?? null,
      clientSignature: parsed.data.clientSignature ?? null,
      assignedEmployeeId: parsed.data.assignedEmployeeId,
      objective: parsed.data.objective ?? null,
    },
  };
}

export function statusFromBody(body: Record<string, unknown>): InterventionStatus | null {
  const value = body.status;
  return value === 'planned' || value === 'done' || value === 'cancelled' ? value : null;
}

// ---------------------------------------------------------------------------
// Collaborateurs
// ---------------------------------------------------------------------------

export interface EmployeeFormValues {
  firstName: string;
  lastName: string;
  tone: string;
  active: boolean;
  licenseCategories: string[];
  licenseNumber: string;
  emailPro: string;
  emailPersonal: string;
  function: string;
  functionOther: string;
  managerId: string;
  userId: string;
  showOnReport: boolean;
  googleCalendarId: string;
  googleCalendarSync: boolean;
  canSchedule: boolean;
  canFillReport: boolean;
  canSendClientEmail: boolean;
  canDrive: boolean;
}

export function emptyEmployeeForm(): EmployeeFormValues {
  return {
    firstName: '',
    lastName: '',
    tone: '0',
    active: true,
    licenseCategories: [],
    licenseNumber: '',
    emailPro: '',
    emailPersonal: '',
    function: 'ouvrier',
    functionOther: '',
    managerId: '',
    userId: '',
    showOnReport: true,
    googleCalendarId: '',
    googleCalendarSync: false,
    canSchedule: false,
    canFillReport: true,
    canSendClientEmail: false,
    canDrive: false,
  };
}

export function employeeFormValues(employee: Employee): EmployeeFormValues {
  return {
    firstName: employee.first_name ?? '',
    lastName: employee.last_name ?? '',
    tone: String(employee.tone),
    active: employee.active,
    licenseCategories: employee.license_categories,
    licenseNumber: employee.license_number ?? '',
    emailPro: employee.email_pro ?? '',
    emailPersonal: employee.email_personal ?? '',
    function: employee.function,
    functionOther: employee.function_other ?? '',
    managerId: employee.manager_id ? String(employee.manager_id) : '',
    userId: employee.user_id ? String(employee.user_id) : '',
    showOnReport: employee.show_on_report,
    googleCalendarId: employee.google_calendar_id ?? '',
    googleCalendarSync: employee.google_calendar_sync,
    canSchedule: employee.can_schedule,
    canFillReport: employee.can_fill_report,
    canSendClientEmail: employee.can_send_client_email,
    canDrive: employee.can_drive,
  };
}

export function parseEmployeeForm(
  body: Record<string, unknown>,
): ParseResult<EmployeeFormValues, EmployeeInput> {
  const values: EmployeeFormValues = {
    firstName: text(body, 'first_name'),
    lastName: text(body, 'last_name'),
    tone: text(body, 'tone'),
    active: bool(body, 'active'),
    licenseCategories: [...new Set(toArray(body.license_categories))].filter((entry) =>
      (LICENSE_CATEGORIES as readonly string[]).includes(entry),
    ),
    licenseNumber: text(body, 'license_number'),
    emailPro: text(body, 'email_pro'),
    emailPersonal: text(body, 'email_personal'),
    function: text(body, 'function'),
    functionOther: text(body, 'function_other'),
    managerId: text(body, 'manager_id'),
    userId: text(body, 'user_id'),
    showOnReport: bool(body, 'show_on_report'),
    googleCalendarId: text(body, 'google_calendar_id'),
    googleCalendarSync: bool(body, 'google_calendar_sync'),
    canSchedule: bool(body, 'can_schedule'),
    canFillReport: bool(body, 'can_fill_report'),
    canSendClientEmail: bool(body, 'can_send_client_email'),
    canDrive: bool(body, 'can_drive'),
  };

  const errors: Record<string, string> = {};
  const tone = toInt(values.tone);
  if (tone === null || tone < 0 || tone > 19) errors.tone = 'Couleur invalide.';
  const managerId = values.managerId ? toInt(values.managerId) : null;
  if (values.managerId && managerId === null) errors.managerId = 'Responsable invalide.';
  const userId = values.userId ? toInt(values.userId) : null;
  if (values.userId && userId === null) errors.userId = 'Compte de connexion invalide.';
  if (values.googleCalendarSync && !values.googleCalendarId) {
    errors.googleCalendarId = 'Renseigne l’agenda Google de destination pour activer la duplication.';
  }

  if (Object.keys(errors).length > 0) return { values, errors };

  const parsed = employeeInputSchema.safeParse({
    firstName: values.firstName,
    lastName: values.lastName,
    tone: tone ?? 0,
    active: values.active,
    licenseCategories: values.licenseCategories,
    licenseNumber: values.licenseNumber || null,
    emailPro: values.emailPro || null,
    emailPersonal: values.emailPersonal || null,
    function: values.function,
    functionOther: values.functionOther || null,
    managerId,
    userId,
    showOnReport: values.showOnReport,
    googleCalendarId: values.googleCalendarId || null,
    googleCalendarSync: values.googleCalendarSync,
    canSchedule: values.canSchedule,
    canFillReport: values.canFillReport,
    canSendClientEmail: values.canSendClientEmail,
    canDrive: values.canDrive,
  });

  if (!parsed.success) return { values, errors: zodErrors(parsed.error) };

  return {
    values,
    errors: {},
    input: {
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      tone: parsed.data.tone,
      active: parsed.data.active,
      licenseCategories: parsed.data.licenseCategories as LicenseCategory[],
      licenseNumber: parsed.data.licenseNumber ?? null,
      emailPro: parsed.data.emailPro ?? null,
      emailPersonal: parsed.data.emailPersonal ?? null,
      function: parsed.data.function,
      functionOther: parsed.data.functionOther ?? null,
      managerId: parsed.data.managerId,
      userId: parsed.data.userId,
      showOnReport: parsed.data.showOnReport,
      googleCalendarId: parsed.data.googleCalendarId ?? null,
      googleCalendarSync: parsed.data.googleCalendarSync,
      canSchedule: parsed.data.canSchedule,
      canFillReport: parsed.data.canFillReport,
      canSendClientEmail: parsed.data.canSendClientEmail,
      canDrive: parsed.data.canDrive,
    },
  };
}

// ---------------------------------------------------------------------------
// Véhicules
// ---------------------------------------------------------------------------

export interface VehicleFormValues {
  type: string;
  model: string;
  registration: string;
  active: boolean;
}

export function emptyVehicleForm(): VehicleFormValues {
  return { type: 'VL', model: '', registration: '', active: true };
}

export function parseVehicleForm(
  body: Record<string, unknown>,
): ParseResult<VehicleFormValues, VehicleInput> {
  const values: VehicleFormValues = {
    type: text(body, 'type'),
    model: text(body, 'model'),
    registration: text(body, 'registration').toUpperCase(),
    active: bool(body, 'active'),
  };

  const parsed = vehicleInputSchema.safeParse(values);
  if (!parsed.success) return { values, errors: zodErrors(parsed.error) };

  return {
    values,
    errors: {},
    input: {
      type: parsed.data.type,
      model: parsed.data.model,
      registration: parsed.data.registration,
      active: parsed.data.active,
    },
  };
}

// ---------------------------------------------------------------------------
// Indisponibilités / déplacements professionnels
// ---------------------------------------------------------------------------

export interface PlanningBlockFormValues {
  employeeId: string;
  type: string;
  title: string;
  startsAt: string;
  endsAt: string;
  notes: string;
  reason: string;
}

export function emptyPlanningBlockForm(defaults: {
  startsAt: string;
  endsAt: string;
}): PlanningBlockFormValues {
  return {
    employeeId: '',
    type: 'indisponibilite',
    title: '',
    startsAt: defaults.startsAt,
    endsAt: defaults.endsAt,
    notes: '',
    reason: '',
  };
}

export function planningBlockFormValues(block: {
  employee_id: number | null;
  type: string;
  title: string;
  starts_at: string;
  ends_at: string;
  notes: string | null;
  reason: string | null;
}, timezone: string): PlanningBlockFormValues {
  return {
    employeeId: block.employee_id ? String(block.employee_id) : '',
    type: block.type,
    title: block.title,
    startsAt: toDateTimeInput(block.starts_at, timezone),
    endsAt: toDateTimeInput(block.ends_at, timezone),
    notes: block.notes ?? '',
    reason: block.reason ?? '',
  };
}

export function parsePlanningBlockForm(
  body: Record<string, unknown>,
  timezone: string,
): ParseResult<PlanningBlockFormValues, PlanningBlockInput> {
  const values: PlanningBlockFormValues = {
    employeeId: text(body, 'employee_id'),
    type: text(body, 'type'),
    title: text(body, 'title'),
    startsAt: text(body, 'starts_at'),
    endsAt: text(body, 'ends_at'),
    notes: text(body, 'notes'),
    reason: text(body, 'reason'),
  };

  const errors: Record<string, string> = {};
  const employeeId = values.employeeId ? toInt(values.employeeId) : null;
  if (values.employeeId && employeeId === null) errors.employeeId = 'Salarié invalide.';

  const startsAt = parseDateTimeInput(values.startsAt, timezone);
  const endsAt = parseDateTimeInput(values.endsAt, timezone);
  if (!startsAt) errors.startsAt = 'Date de début invalide.';
  if (!endsAt) errors.endsAt = 'Date de fin invalide.';

  if (Object.keys(errors).length > 0) return { values, errors };

  const parsed = planningBlockInputSchema.safeParse({
    employeeId,
    type: values.type || 'indisponibilite',
    title: values.title,
    startsAt,
    endsAt,
    notes: values.notes || null,
    reason: values.reason || null,
  });

  if (!parsed.success) return { values, errors: zodErrors(parsed.error) };

  return {
    values,
    errors: {},
    input: {
      employeeId: parsed.data.employeeId,
      type: parsed.data.type,
      title: parsed.data.title,
      startsAt: parsed.data.startsAt,
      endsAt: parsed.data.endsAt,
      notes: parsed.data.notes ?? null,
      reason: parsed.data.reason ?? null,
    },
  };
}
