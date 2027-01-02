import { z } from 'zod';
import {
  EMPLOYEE_FUNCTIONS,
  LICENSE_CATEGORIES,
  PLANNING_BLOCK_TYPES,
  REPORT_KINDS,
  VEHICLE_TYPES,
} from './types.js';

const nullableText = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }, z.string().max(max).nullable());

const nullableEmail = z.preprocess((value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z.email('Adresse e-mail invalide.').max(190, 'Adresse e-mail trop longue.').nullable());

const nullableDate = z.preprocess((value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ attendu).')
  .nullable());

const nullableTime = z.preprocess((value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure invalide (HH:MM attendu).')
  .nullable());

const nullableSignature = z.preprocess((value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z
  .string()
  .max(400_000, 'Signature trop volumineuse.')
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 'Signature invalide.')
  .nullable());

export const interventionPhaseSchema = z.enum(['premier', 'suite', 'fin']);

export const clientKindSchema = z.enum([
  'particulier',
  'entreprise',
  'copropriete',
  'institution',
]);

export const clientInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Le nom est obligatoire.')
    .max(120, 'Le nom ne peut pas dépasser 120 caractères.'),
  displayName: nullableText(120),
  company: nullableText(120),
  kind: clientKindSchema,
  email: nullableEmail,
  phone: nullableText(40),
  address: nullableText(500),
  postalCode: nullableText(12),
  city: nullableText(120),
  notes: nullableText(5000),
  reference: nullableText(40),
  contractNumber: nullableText(60),
  contractStartedOn: nullableDate,
  contractLastOn: nullableDate,
  sapStatus: nullableText(20),
  visitsPerYear: z.number().int().min(0).max(365).nullable(),
  estimatedMinutes: z.number().int().min(0).max(1440).nullable(),
  monthlyAmountCents: z.number().int().min(0).max(100_000_000).nullable(),
  annualAmountCents: z.number().int().min(0).max(100_000_000).nullable(),
  contractReviewOn: nullableDate,
  signedOn: nullableDate,
  remarks: nullableText(5000),
  contactName: nullableText(120),
  contactRole: nullableText(60),
  contactAddress: nullableText(200),
  extra: z
    .record(z.string().max(60), z.union([z.string().max(1000), z.boolean()]))
    .default({}),
});

export const clientContactInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Le nom du contact est obligatoire.')
    .max(120, 'Le nom du contact ne peut pas dépasser 120 caractères.'),
  role: nullableText(60),
  address: nullableText(200),
  phone: nullableText(40),
  email: nullableEmail,
});

const checklistItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  done: z.boolean(),
});

export const interventionInputSchema = z.object({
  clientId: z.number().int().positive(),
  templateId: z.number().int().positive().nullable(),
  title: z
    .string()
    .trim()
    .min(2, 'Le titre doit contenir au moins 2 caractères.')
    .max(120, 'Le titre ne peut pas dépasser 120 caractères.'),
  scheduledAt: z
    .string()
    .refine((value) => Number.isFinite(Date.parse(value)), 'Date invalide.'),
  durationMin: z.number().int().min(15, 'Durée minimale : 15 minutes.').max(1440, 'Durée maximale : 24 heures.'),
  address: nullableText(500),
  notes: nullableText(5000),
  checklist: z.array(checklistItemSchema).max(100, 'La checklist est limitée à 100 lignes.'),
  customFields: z.record(z.string(), z.union([z.string().max(5000), z.boolean()])),
  phase: interventionPhaseSchema,
  arrivalTime: nullableTime,
  departureTime: nullableTime,
  workers: nullableText(200),
  description: nullableText(5000),
  observations: nullableText(5000),
  doneAt: nullableText(120),
  doneOn: nullableDate,
  responsibleName: nullableText(120),
  responsibleSignature: nullableSignature,
  clientSignature: nullableSignature,
  assignedEmployeeId: z.number().int().positive().nullable(),
  objective: nullableText(300),
});

export function zodErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Collaborateurs, véhicules et événements de planning
// ---------------------------------------------------------------------------

export const employeeInputSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'Le prénom est obligatoire.')
    .max(80, 'Le prénom ne peut pas dépasser 80 caractères.'),
  lastName: z
    .string()
    .trim()
    .min(1, 'Le nom est obligatoire.')
    .max(80, 'Le nom ne peut pas dépasser 80 caractères.'),
  tone: z.number().int().min(0).max(19),
  active: z.boolean(),
  licenseCategories: z.array(z.enum(LICENSE_CATEGORIES)).max(12),
  licenseNumber: nullableText(40),
  emailPro: nullableEmail,
  emailPersonal: nullableEmail,
  function: z.enum(EMPLOYEE_FUNCTIONS),
  functionOther: nullableText(80),
  managerId: z.number().int().positive().nullable(),
  userId: z.number().int().positive().nullable(),
  showOnReport: z.boolean(),
  googleCalendarId: nullableText(190),
  googleCalendarSync: z.boolean(),
  canSchedule: z.boolean(),
  canFillReport: z.boolean(),
  canSendClientEmail: z.boolean(),
  canDrive: z.boolean(),
});

const reportText = (max: number) => z.string().max(max).default('');

/** État JSON d'un compte rendu de visite ; les photos vivent en base, pas dans ce JSON. */
export const visitReportStateSchema = z.object({
  step: z.coerce.number().int().min(0).max(3).default(0),
  info: z
    .object({
      kind: z.enum(REPORT_KINDS).default('Résidence'),
      date: reportText(20),
      heure: reportText(10),
      visiteur: reportText(120),
      client: reportText(200),
      syndic: reportText(200),
      syndicContact: reportText(120),
      syndicFonction: reportText(120),
      syndicTel: reportText(60),
      syndicMail: reportText(190),
      siteNom: reportText(120),
      siteFonction: reportText(120),
      siteTel: reportText(60),
      siteMail: reportText(190),
      contact: reportText(200),
      adresse: reportText(300),
      surface: reportText(40),
      surfaceNR: z.boolean().default(true),
      demandeurs: z.array(z.string().max(120)).max(20).default([]),
      demandeurAutre: reportText(300),
      meteo: reportText(120),
      acces: reportText(300),
      objet: reportText(5000),
      instNature: reportText(120),
      instService: reportText(200),
      instSiret: reportText(40),
      instRefNom: reportText(120),
      instRefFonction: reportText(120),
      instRefTel: reportText(60),
      instRefMail: reportText(190),
    })
    .prefault({}),
  zones: z
    .array(
      z.object({
        id: z.string().max(40),
        nom: reportText(120),
        type: reportText(60),
        etat: reportText(40),
        probs: z.array(z.string().max(120)).max(40).default([]),
        probAutre: reportText(300),
        typeAutre: reportText(120),
        obs: reportText(5000),
      }),
    )
    .max(50)
    .default([]),
  props: z
    .array(
      z.object({
        id: z.string().max(40),
        titre: reportText(200),
        zone: reportText(40),
        prio: reportText(40),
        delai: reportText(120),
        actions: z.array(z.string().max(120)).max(10).default([]),
        actionAutre: reportText(300),
        desc: reportText(5000),
      }),
    )
    .max(100)
    .default([]),
  synth: reportText(10000),
  suite: reportText(10000),
  to: reportText(190),
});

export const vehicleInputSchema = z.object({
  type: z.enum(VEHICLE_TYPES),
  model: z
    .string()
    .trim()
    .min(1, 'Le modèle est obligatoire.')
    .max(120, 'Le modèle ne peut pas dépasser 120 caractères.'),
  registration: z
    .string()
    .trim()
    .min(1, "L'immatriculation est obligatoire.")
    .max(20, "L'immatriculation ne peut pas dépasser 20 caractères."),
  active: z.boolean(),
});

export const planningBlockInputSchema = z
  .object({
    employeeId: z.number().int().positive().nullable(),
    type: z.enum(PLANNING_BLOCK_TYPES),
    title: z
      .string()
      .trim()
      .min(2, 'Le libellé doit contenir au moins 2 caractères.')
      .max(120, 'Le libellé ne peut pas dépasser 120 caractères.'),
    startsAt: z
      .string()
      .refine((value) => Number.isFinite(Date.parse(value)), 'Début invalide.'),
    endsAt: z
      .string()
      .refine((value) => Number.isFinite(Date.parse(value)), 'Fin invalide.'),
    notes: nullableText(1000),
  reason: nullableText(40),
  })
  .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
    message: 'La fin doit être postérieure au début.',
    path: ['endsAt'],
  });
