import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { EmployeeRepository } from '../src/repositories/employee-repository.js';
import { UserRepository } from '../src/repositories/user-repository.js';
import { hashPassword, verifyPassword } from '../src/util/passwords.js';
import { can, canManageEmployee, type SessionUser } from '../src/web/auth.js';

test('gère les utilisateurs et le premier administrateur', () => {
  const db = openDatabase(':memory:');
  const users = new UserRepository(db);

  assert.equal(users.count(), 0);
  const admin = users.ensureAdmin('admin', hashPassword('secret123'));
  assert.ok(admin);
  assert.equal(admin.role, 'admin');
  assert.equal(users.countAdmins(), 1);

  // Un seul bootstrap : les démarrages suivants ne recréent rien.
  assert.equal(users.ensureAdmin('autre', hashPassword('secret123')), null);

  const editor = users.create({
    username: 'editeur',
    passwordHash: hashPassword('motdepasse'),
    role: 'editor',
    canSendClientEmail: true,
    canWriteReport: false,
    active: true,
  });
  assert.equal(users.list().length, 2);
  assert.equal(users.findByUsername('EDITEUR')?.id, editor.id);
  assert.ok(verifyPassword('motdepasse', users.findByUsername('editeur')?.password_hash));
  assert.equal(verifyPassword('faux', users.findByUsername('editeur')?.password_hash), false);

  users.update(editor.id, {
    username: 'editeur',
    role: 'viewer',
    canSendClientEmail: false,
    canWriteReport: true,
    active: true,
    passwordHash: null,
  });
  assert.equal(users.get(editor.id)?.role, 'viewer');
  assert.equal(users.get(editor.id)?.can_write_report, true);
  assert.ok(verifyPassword('motdepasse', users.findByUsername('editeur')?.password_hash));

  users.delete(editor.id);
  assert.equal(users.count(), 1);
  db.close();
});

test('permissions par rôle, droit d’envoi au client et droit compte rendu', () => {
  const admin: SessionUser = { id: 1, username: 'a', role: 'admin', canSendClientEmail: false, canWriteReport: false, employeeId: null };
  const editor: SessionUser = { id: 2, username: 'e', role: 'editor', canSendClientEmail: false, canWriteReport: false, employeeId: null };
  const sender: SessionUser = { id: 3, username: 's', role: 'editor', canSendClientEmail: true, canWriteReport: true, employeeId: null };
  const viewer: SessionUser = { id: 4, username: 'v', role: 'viewer', canSendClientEmail: true, canWriteReport: true, employeeId: null };

  assert.equal(can(admin, 'admin'), true);
  assert.equal(can(admin, 'send_client_email'), true);
  assert.equal(can(editor, 'edit'), true);
  assert.equal(can(editor, 'admin'), false);
  assert.equal(can(editor, 'send_client_email'), false);
  assert.equal(can(sender, 'send_client_email'), true);
  assert.equal(can(viewer, 'edit'), false);
  assert.equal(can(viewer, 'send_client_email'), false);
  assert.equal(can(admin, 'write_report'), true);
  assert.equal(can(editor, 'write_report'), false);
  assert.equal(can(sender, 'write_report'), true);
  assert.equal(can(viewer, 'write_report'), false);
  assert.equal(can(null, 'write_report'), false);
  assert.equal(can(null, 'edit'), false);
});

test('un responsable gère son équipe, un collaborateur se gère lui-même', () => {
  const db = openDatabase(':memory:');
  const employees = new EmployeeRepository(db);

  const input = {
    tone: 0,
    active: true,
    licenseCategories: [] as [],
    licenseNumber: null,
    emailPro: null,
    emailPersonal: null,
    functionOther: null,
    userId: null,
    canSchedule: false,
    canFillReport: true,
    canSendClientEmail: false,
    canDrive: false,
  };

  const manager = employees.create({
    ...input,
    firstName: 'Chef',
    lastName: 'Un',
    function: 'chef_equipe',
    managerId: null,
  });
  const worker = employees.create({
    ...input,
    firstName: 'Ouvrier',
    lastName: 'Deux',
    function: 'ouvrier',
    managerId: manager.id,
  });
  const intern = employees.create({
    ...input,
    firstName: 'Apprenti',
    lastName: 'Trois',
    function: 'apprenti',
    managerId: worker.id,
  });
  const other = employees.create({
    ...input,
    firstName: 'Autre',
    lastName: 'Quatre',
    function: 'ouvrier',
    managerId: null,
  });

  const list = employees.list();
  const managerUser: SessionUser = {
    id: 1,
    username: 'chef',
    role: 'editor',
    canSendClientEmail: false,
    canWriteReport: false,
    employeeId: manager.id,
  };
  const workerUser: SessionUser = {
    id: 2,
    username: 'ouvrier',
    role: 'editor',
    canSendClientEmail: false,
    canWriteReport: false,
    employeeId: worker.id,
  };
  const adminUser: SessionUser = {
    id: 3,
    username: 'admin',
    role: 'admin',
    canSendClientEmail: false,
    canWriteReport: false,
    employeeId: null,
  };

  assert.equal(canManageEmployee(managerUser, manager.id, list), true);
  assert.equal(canManageEmployee(managerUser, worker.id, list), true);
  assert.equal(canManageEmployee(managerUser, intern.id, list), true);
  assert.equal(canManageEmployee(managerUser, other.id, list), false);
  assert.equal(canManageEmployee(workerUser, worker.id, list), true);
  assert.equal(canManageEmployee(workerUser, manager.id, list), false);
  assert.equal(canManageEmployee(adminUser, other.id, list), true);
  assert.equal(canManageEmployee(adminUser, null, list), true);
  assert.equal(canManageEmployee(managerUser, null, list), false);

  db.close();
});
