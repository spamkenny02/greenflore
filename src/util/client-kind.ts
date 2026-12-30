import type { ClientKind } from '../types.js';

export const CLIENT_KINDS: ClientKind[] = [
  'particulier',
  'copropriete',
  'entreprise',
  'institution',
];

export const CLIENT_KIND_LABELS: Record<ClientKind, string> = {
  particulier: 'Particulier',
  entreprise: 'Entreprise',
  copropriete: 'Copropriété',
  institution: 'Institution',
};

export function isClientKind(value: string): value is ClientKind {
  return value in CLIENT_KIND_LABELS;
}
