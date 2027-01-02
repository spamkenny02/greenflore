import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportWorkerOptions } from '../src/web/routes/planning.js';
import type { Employee } from '../src/types.js';

function employee(first: string, last: string, overrides: Partial<Employee> = {}): Employee {
  return {
    id: 1,
    name: `${first} ${last}`,
    first_name: first,
    last_name: last,
    tone: 0,
    active: true,
    license_categories: [],
    license_number: null,
    email_pro: null,
    email_personal: null,
    function: 'ouvrier',
    function_other: null,
    manager_id: null,
    user_id: null,
    photo: null,
    show_on_report: true,
    google_calendar_id: null,
    google_calendar_sync: false,
    can_schedule: false,
    can_fill_report: true,
    can_send_client_email: false,
    can_drive: false,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

test('intervenants des bons : prénom seul, initiale en cas de doublon, masquables', () => {
  const options = reportWorkerOptions([
    employee('Julien', 'Martin'),
    employee('Marie', 'Dupont'),
    employee('Marie', 'Petit'),
    employee('Paul', 'Bernard', { show_on_report: false }),
    employee('Luc', 'Durand', { active: false }),
  ]);
  assert.deepEqual(options, ['Julien', 'Marie D.', 'Marie P.']);
});
