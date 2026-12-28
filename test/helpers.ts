import type { ClientInput, Intervention, InterventionInput } from '../src/types.js';

/** Fiche client complète pour les tests (tous les champs requis). */
export function makeClientInput(overrides: Partial<ClientInput> = {}): ClientInput {
  return {
    name: 'ACME',
    displayName: null,
    company: 'ACME SARL',
    kind: 'entreprise',
    email: 'contact@acme.test',
    phone: '0600000000',
    address: '1 rue de la Paix',
    postalCode: '75002',
    city: 'Paris',
    notes: null,
    reference: '42',
    contractNumber: 'C-42',
    contractStartedOn: '2024-01-01',
    contractLastOn: null,
    sapStatus: 'SAP',
    visitsPerYear: 12,
    estimatedMinutes: 120,
    monthlyAmountCents: 14900,
    annualAmountCents: 178800,
    contractReviewOn: null,
    signedOn: null,
    remarks: null,
    contactName: 'Mme ACME',
    contactRole: 'Cliente',
    contactAddress: 'Sur place',
    ...overrides,
  };
}

/** Intervention complète pour les tests. */
export function makeInterventionInput(
  clientId: number,
  overrides: Partial<InterventionInput> = {},
): InterventionInput {
  return {
    clientId,
    templateId: null,
    title: 'Intervention test',
    scheduledAt: '2026-03-04T09:00:00.000Z',
    durationMin: 60,
    address: null,
    notes: null,
    checklist: [],
    customFields: {},
    phase: 'premier',
    arrivalTime: null,
    departureTime: null,
    workers: null,
    description: null,
    observations: null,
    doneAt: null,
    doneOn: null,
    responsibleName: null,
    responsibleSignature: null,
    clientSignature: null,
    assignedEmployeeId: null,
    objective: null,
    ...overrides,
  };
}

/** Intervention complète (objet lu en base) pour les tests. */
export function makeIntervention(overrides: Partial<Intervention> = {}): Intervention {
  return {
    id: 1,
    client_id: 1,
    template_id: null,
    title: 'Intervention test',
    scheduled_at: '2026-10-26T09:00:00+01:00',
    duration_min: 60,
    status: 'planned',
    address: null,
    notes: null,
    checklist: [],
    custom_fields: {},
    phase: 'premier',
    arrival_time: null,
    departure_time: null,
    workers: 'Julien',
    description: null,
    observations: null,
    done_at: null,
    done_on: null,
    responsible_name: null,
    responsible_signature: null,
    client_signature: null,
    assigned_employee_id: null,
    assigned_employee_name: null,
    objective: null,
    billing_status: 'none',
    sent_at: null,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
    client_name: 'Client Test',
    client_company: null,
    ...overrides,
  };
}
