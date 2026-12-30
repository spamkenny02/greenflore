import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AppConfig } from './config.js';
import { openDatabase, type Database } from './db/database.js';
import { AuditRepository } from './repositories/audit-repository.js';
import { ClientContactRepository } from './repositories/client-contact-repository.js';
import { ClientRepository } from './repositories/client-repository.js';
import { EmployeeRepository } from './repositories/employee-repository.js';
import { InterventionRepository } from './repositories/intervention-repository.js';
import { InterventionPhotoRepository } from './repositories/intervention-photo-repository.js';
import { PlanningBlockRepository } from './repositories/planning-block-repository.js';
import { UserRepository } from './repositories/user-repository.js';
import { VisitReportRepository } from './repositories/visit-report-repository.js';
import { VehicleRepository } from './repositories/vehicle-repository.js';
import { CalendarService } from './services/calendar-service.js';
import { ClientFieldsService } from './services/client-fields-service.js';
import { ClientContactService } from './services/client-contact-service.js';
import { ClientMergeService } from './services/client-merge-service.js';
import { ImportStaging } from './services/import-staging.js';
import { MailService } from './services/mail-service.js';
import { PhotoStorage } from './services/photo-storage.js';
import { SheetConfigService } from './services/sheet-config-service.js';

export interface AppContext {
  config: AppConfig;
  db: Database;
  clients: ClientRepository;
  contacts: ClientContactRepository;
  employees: EmployeeRepository;
  interventions: InterventionRepository;
  photos: InterventionPhotoRepository;
  users: UserRepository;
  vehicles: VehicleRepository;
  planningBlocks: PlanningBlockRepository;
  reports: VisitReportRepository;
  audit: AuditRepository;
  calendar: CalendarService;
  merge: ClientMergeService;
  contactService: ClientContactService;
  sheetConfig: SheetConfigService;
  clientFields: ClientFieldsService;
  staging: ImportStaging;
  photoStorage: PhotoStorage;
  mail: MailService;
  close(): void;
}

export function createContext(config: AppConfig): AppContext {
  const db = openDatabase(config.databasePath);
  const clients = new ClientRepository(db);
  const contacts = new ClientContactRepository(db);
  const importDirectory =
    config.databasePath === ':memory:'
      ? join(tmpdir(), 'greenflore-imports')
      : join(dirname(config.databasePath), 'imports');
  const uploadDirectory =
    config.databasePath === ':memory:'
      ? join(tmpdir(), 'greenflore-uploads')
      : join(dirname(config.databasePath), 'uploads');

  return {
    config,
    db,
    clients,
    contacts,
    employees: new EmployeeRepository(db),
    interventions: new InterventionRepository(db),
    photos: new InterventionPhotoRepository(db),
    users: new UserRepository(db),
    vehicles: new VehicleRepository(db),
    planningBlocks: new PlanningBlockRepository(db),
    reports: new VisitReportRepository(db),
    audit: new AuditRepository(db),
    calendar: new CalendarService(config),
    merge: new ClientMergeService(db, clients, contacts),
    contactService: new ClientContactService(db, clients, contacts),
    sheetConfig: new SheetConfigService(db),
    clientFields: new ClientFieldsService(db),
    staging: new ImportStaging(importDirectory),
    photoStorage: new PhotoStorage(uploadDirectory),
    mail: new MailService(config),
    close() {
      db.close();
    },
  };
}
