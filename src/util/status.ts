import type { InterventionPhase, InterventionStatus } from '../types.js';

export interface StatusMeta {
  label: string;
  tone: 'lime' | 'orange' | 'red' | 'neutral';
  icon: string;
}

export const statusMeta: Record<InterventionStatus, StatusMeta> = {
  planned: { label: 'Planifiée', tone: 'lime', icon: '◷' },
  done: { label: 'Terminée', tone: 'neutral', icon: '✓' },
  cancelled: { label: 'Annulée', tone: 'red', icon: '×' },
};

export const phaseMeta: Record<InterventionPhase, { label: string; short: string }> = {
  premier: { label: 'Premier passage', short: 'Prem' },
  suite: { label: 'Suite', short: 'Suite' },
  fin: { label: 'Fin', short: 'Fin' },
};

export function isInterventionStatus(value: unknown): value is InterventionStatus {
  return value === 'planned' || value === 'done' || value === 'cancelled';
}
