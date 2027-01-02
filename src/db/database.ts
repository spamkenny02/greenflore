import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS intervention_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    duration_min INTEGER NOT NULL DEFAULT 60,
    checklist TEXT NOT NULL DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS interventions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    template_id INTEGER REFERENCES intervention_templates(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    scheduled_at TEXT NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 60,
    status TEXT NOT NULL DEFAULT 'planned'
      CHECK (status IN ('planned', 'done', 'cancelled')),
    address TEXT,
    notes TEXT,
    checklist TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_interventions_scheduled
    ON interventions(scheduled_at);
  CREATE INDEX IF NOT EXISTS idx_interventions_client
    ON interventions(client_id);
  CREATE INDEX IF NOT EXISTS idx_interventions_status
    ON interventions(status);

  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
  `,
  // 002 : fichier client enrichi (contrat, montants, site, contact principal)
  // et contacts multiples, inspiré du dossier clients historique.
  `
  ALTER TABLE clients ADD COLUMN kind TEXT NOT NULL DEFAULT 'particulier'
    CHECK (kind IN ('particulier', 'entreprise'));
  ALTER TABLE clients ADD COLUMN reference TEXT;
  ALTER TABLE clients ADD COLUMN display_name TEXT;
  ALTER TABLE clients ADD COLUMN contract_number TEXT;
  ALTER TABLE clients ADD COLUMN contract_started_on TEXT;
  ALTER TABLE clients ADD COLUMN contract_last_on TEXT;
  ALTER TABLE clients ADD COLUMN sap_status TEXT;
  ALTER TABLE clients ADD COLUMN visits_per_year INTEGER;
  ALTER TABLE clients ADD COLUMN estimated_minutes INTEGER;
  ALTER TABLE clients ADD COLUMN monthly_amount_cents INTEGER;
  ALTER TABLE clients ADD COLUMN annual_amount_cents INTEGER;
  ALTER TABLE clients ADD COLUMN contract_review_on TEXT;
  ALTER TABLE clients ADD COLUMN postal_code TEXT;
  ALTER TABLE clients ADD COLUMN city TEXT;
  ALTER TABLE clients ADD COLUMN signed_on TEXT;
  ALTER TABLE clients ADD COLUMN remarks TEXT;
  ALTER TABLE clients ADD COLUMN contact_name TEXT;
  ALTER TABLE clients ADD COLUMN contact_role TEXT;
  ALTER TABLE clients ADD COLUMN contact_address TEXT;

  CREATE INDEX IF NOT EXISTS idx_clients_reference ON clients(reference);
  CREATE INDEX IF NOT EXISTS idx_clients_display
    ON clients(display_name COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS client_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    role TEXT,
    address TEXT,
    phone TEXT,
    email TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_client_contacts_client
    ON client_contacts(client_id);
  `,
  // 003 : champs de la fiche d'intervention papier (phase, horaires,
  // intervenants, description, observations, signatures).
  `
  ALTER TABLE interventions ADD COLUMN phase TEXT NOT NULL DEFAULT 'premier'
    CHECK (phase IN ('premier', 'suite', 'fin'));
  ALTER TABLE interventions ADD COLUMN arrival_time TEXT;
  ALTER TABLE interventions ADD COLUMN departure_time TEXT;
  ALTER TABLE interventions ADD COLUMN workers TEXT;
  ALTER TABLE interventions ADD COLUMN description TEXT;
  ALTER TABLE interventions ADD COLUMN observations TEXT;
  ALTER TABLE interventions ADD COLUMN done_at TEXT;
  ALTER TABLE interventions ADD COLUMN done_on TEXT;
  ALTER TABLE interventions ADD COLUMN responsible_name TEXT;
  ALTER TABLE interventions ADD COLUMN responsible_signature TEXT;
  ALTER TABLE interventions ADD COLUMN client_signature TEXT;
  `,
  // 004 : la fiche modèle reprend le compte rendu de la fiche papier.
  `ALTER TABLE intervention_templates ADD COLUMN observations TEXT;`,
  // 005 : réglages de l'application (éditeur de fiche) et champs libres
  // saisis sur chaque intervention.
  `
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ALTER TABLE interventions ADD COLUMN custom_fields TEXT NOT NULL DEFAULT '{}';
  `,
  // 006 : équipe d'intervenants (couleurs de l'agenda, sélection sur les fiches).
  `
  CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    tone INTEGER NOT NULL DEFAULT 0 CHECK (tone BETWEEN 0 AND 5),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_name
    ON employees(name COLLATE NOCASE);
  `,
  // 007 : programmation enrichie (responsable, objectif), facturation,
  // envoi au client et photos jointes au compte rendu.
  `
  ALTER TABLE interventions ADD COLUMN assigned_employee_id INTEGER
    REFERENCES employees(id) ON DELETE SET NULL;
  ALTER TABLE interventions ADD COLUMN objective TEXT;
  ALTER TABLE interventions ADD COLUMN billing_status TEXT NOT NULL DEFAULT 'none'
    CHECK (billing_status IN ('none', 'to_invoice', 'paid'));
  ALTER TABLE interventions ADD COLUMN sent_at TEXT;

  CREATE TABLE IF NOT EXISTS intervention_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intervention_id INTEGER NOT NULL REFERENCES interventions(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_intervention_photos_intervention
    ON intervention_photos(intervention_id);
  `,
  // 008 : comptes utilisateurs et droits (rôle + envoi au client).
  `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer'
      CHECK (role IN ('admin', 'editor', 'viewer')),
    can_send_client_email INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username
    ON users(username COLLATE NOCASE);
  `,
  // 009 : élargit les types de clients (copropriété, institution).
  // SQLite ne sait pas modifier un CHECK : on reconstruit la table.
  // Le marqueur désactive temporairement les clés étrangères dans openDatabase.
  `
  --@foreign_keys_off
  CREATE TABLE clients_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'particulier'
      CHECK (kind IN ('particulier', 'entreprise', 'copropriete', 'institution')),
    reference TEXT,
    display_name TEXT,
    contract_number TEXT,
    contract_started_on TEXT,
    contract_last_on TEXT,
    sap_status TEXT,
    visits_per_year INTEGER,
    estimated_minutes INTEGER,
    monthly_amount_cents INTEGER,
    annual_amount_cents INTEGER,
    contract_review_on TEXT,
    postal_code TEXT,
    city TEXT,
    signed_on TEXT,
    remarks TEXT,
    contact_name TEXT,
    contact_role TEXT,
    contact_address TEXT
  );

  INSERT INTO clients_new (
    id, name, company, email, phone, address, notes, created_at, updated_at, kind,
    reference, display_name, contract_number, contract_started_on, contract_last_on,
    sap_status, visits_per_year, estimated_minutes, monthly_amount_cents,
    annual_amount_cents, contract_review_on, postal_code, city, signed_on, remarks,
    contact_name, contact_role, contact_address
  )
  SELECT
    id, name, company, email, phone, address, notes, created_at, updated_at, kind,
    reference, display_name, contract_number, contract_started_on, contract_last_on,
    sap_status, visits_per_year, estimated_minutes, monthly_amount_cents,
    annual_amount_cents, contract_review_on, postal_code, city, signed_on, remarks,
    contact_name, contact_role, contact_address
  FROM clients;

  DROP TABLE clients;
  ALTER TABLE clients_new RENAME TO clients;

  CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name COLLATE NOCASE);
  CREATE INDEX IF NOT EXISTS idx_clients_reference ON clients(reference);
  CREATE INDEX IF NOT EXISTS idx_clients_display ON clients(display_name COLLATE NOCASE);
  `,
  // 010 : dossier collaborateur complet, véhicules et événements de planning
  // (indisponibilités, déplacements professionnels).
  `
  ALTER TABLE employees ADD COLUMN first_name TEXT;
  ALTER TABLE employees ADD COLUMN last_name TEXT;
  ALTER TABLE employees ADD COLUMN license_categories TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE employees ADD COLUMN license_number TEXT;
  ALTER TABLE employees ADD COLUMN function TEXT NOT NULL DEFAULT 'ouvrier'
    CHECK (function IN ('administrateur','conducteur_travaux','chef_equipe','ouvrier','apprenti','autre'));
  ALTER TABLE employees ADD COLUMN function_other TEXT;
  ALTER TABLE employees ADD COLUMN manager_id INTEGER
    REFERENCES employees(id) ON DELETE SET NULL;
  ALTER TABLE employees ADD COLUMN can_schedule INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE employees ADD COLUMN can_fill_report INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE employees ADD COLUMN can_send_client_email INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE employees ADD COLUMN can_drive INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK (type IN ('VL','fourgonnette','fourgon','benne','PL')),
    model TEXT NOT NULL,
    registration TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicles_registration
    ON vehicles(registration COLLATE NOCASE);

  CREATE TABLE IF NOT EXISTS planning_blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('indisponibilite','deplacement','formation','fournitures','autre')),
    title TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_planning_blocks_range
    ON planning_blocks(starts_at, ends_at);
  `,
  // 011 : e-mails des collaborateurs et motif des indisponibilités.
  `
  ALTER TABLE employees ADD COLUMN email_pro TEXT;
  ALTER TABLE employees ADD COLUMN email_personal TEXT;
  ALTER TABLE planning_blocks ADD COLUMN reason TEXT;
  `,
  // 012 : rattachement d'un collaborateur à un compte de connexion
  // (droits « responsable ou lui-même » sur le planning).
  `
  ALTER TABLE employees ADD COLUMN user_id INTEGER
    REFERENCES users(id) ON DELETE SET NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_user
    ON employees(user_id) WHERE user_id IS NOT NULL;
  `,
  // 013 : droit dédié « Compte rendu » et comptes rendus de visite
  // (assistant en 4 étapes inspiré du modèle Canva Greenflore).
  `
  ALTER TABLE users ADD COLUMN can_write_report INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE IF NOT EXISTS visit_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    state TEXT NOT NULL DEFAULT '{}',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visit_reports_client ON visit_reports(client_id);
  CREATE INDEX IF NOT EXISTS idx_visit_reports_updated ON visit_reports(updated_at DESC);

  CREATE TABLE IF NOT EXISTS visit_report_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL REFERENCES visit_reports(id) ON DELETE CASCADE,
    zone_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visit_report_photos_report
    ON visit_report_photos(report_id);
  `,
  // 014 : champs spécifiques au type de client (JSON), inspirés du
  // formulaire « Nouveau client » Canva Greenflore.
  `
  ALTER TABLE clients ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';
  `,
  // 015 : vignette photo par collaborateur (fichier dans data/uploads).
  `
  ALTER TABLE employees ADD COLUMN photo TEXT;
  `,
  // 016 : 20 couleurs possibles pour les collaborateurs (au lieu de 6).
  // SQLite ne modifie pas un CHECK : reconstruction de la table.
  `
  --@foreign_keys_off
  CREATE TABLE employees_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    tone INTEGER NOT NULL DEFAULT 0 CHECK (tone BETWEEN 0 AND 19),
    active INTEGER NOT NULL DEFAULT 1,
    license_categories TEXT NOT NULL DEFAULT '[]',
    license_number TEXT,
    email_pro TEXT,
    email_personal TEXT,
    function TEXT NOT NULL DEFAULT 'ouvrier'
      CHECK (function IN ('administrateur','conducteur_travaux','chef_equipe','ouvrier','apprenti','autre')),
    function_other TEXT,
    manager_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    can_schedule INTEGER NOT NULL DEFAULT 0,
    can_fill_report INTEGER NOT NULL DEFAULT 1,
    can_send_client_email INTEGER NOT NULL DEFAULT 0,
    can_drive INTEGER NOT NULL DEFAULT 0,
    photo TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  INSERT INTO employees_new (
    id, name, first_name, last_name, tone, active, license_categories, license_number,
    email_pro, email_personal, function, function_other, manager_id, user_id,
    can_schedule, can_fill_report, can_send_client_email, can_drive, photo,
    created_at, updated_at
  )
  SELECT
    id, name, first_name, last_name, tone, active, license_categories, license_number,
    email_pro, email_personal, function, function_other, manager_id, user_id,
    can_schedule, can_fill_report, can_send_client_email, can_drive, photo,
    created_at, updated_at
  FROM employees;

  DROP TABLE employees;
  ALTER TABLE employees_new RENAME TO employees;

  CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_name
    ON employees(name COLLATE NOCASE);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_user
    ON employees(user_id) WHERE user_id IS NOT NULL;
  `,
  // 017 : affichage ou non du collaborateur dans les bons d'intervention.
  `
  ALTER TABLE employees ADD COLUMN show_on_report INTEGER NOT NULL DEFAULT 1;
  `,
  // 018 : synchronisation Google Agenda par collaborateur.
  `
  ALTER TABLE employees ADD COLUMN google_calendar_id TEXT;
  ALTER TABLE employees ADD COLUMN google_calendar_sync INTEGER NOT NULL DEFAULT 0;
  `,
];

export type Database = DatabaseSync;

export function openDatabase(path: string): Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }

  const row = db.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined;
  const currentVersion = Number(row?.user_version ?? 0);

  for (let version = currentVersion; version < MIGRATIONS.length; version += 1) {
    const sql = MIGRATIONS[version];
    if (!sql) continue;

    // Certaines migrations reconstruisent une table : il faut couper les clés
    // étrangères AVANT la transaction, sinon le DROP déclenche les cascades.
    const rebuild = sql.includes('--@foreign_keys_off');
    if (rebuild) db.exec('PRAGMA foreign_keys = OFF;');

    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      if (rebuild) db.exec('PRAGMA foreign_keys = ON;');
      throw error;
    }

    if (rebuild) {
      db.exec('PRAGMA foreign_keys = ON;');
      const violations = db.prepare('PRAGMA foreign_key_check').all();
      if (violations.length > 0) {
        throw new Error(
          `Migration ${version + 1} : clés étrangères invalides après reconstruction.`,
        );
      }
    }
  }

  return db;
}
