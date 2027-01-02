import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

/** Une valeur d'environnement vide est traitée comme absente. */
function envValue(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? undefined : value;
}

function envNumber(name: string): number | undefined {
  const raw = envValue(name);
  if (raw === undefined) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) ? value : undefined;
}

const appSectionSchema = z.object({
  name: z.string().trim().min(1).default('Greenflore'),
  timezone: z.string().trim().default('Europe/Paris'),
  baseUrl: z.string().trim().default('http://localhost:3001'),
});

const serverSectionSchema = z.object({
  host: z.string().trim().default('0.0.0.0'),
  port: z.number().int().positive().max(65535).default(3001),
});

const databaseSectionSchema = z.object({
  path: z.string().trim().min(1).default('./data/5customs-field.sqlite'),
});

const authSectionSchema = z.object({
  username: z.string().trim().min(1).default('admin'),
  password: z.string().optional(),
  passwordHash: z.string().optional(),
  sessionSecret: z.string().optional(),
});

const googleCalendarSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
});

const calendarSectionSchema = z.object({
  uidDomain: z.string().trim().min(1).default('greenflore.local'),
  defaultDurationMin: z.number().int().min(15).max(1440).default(60),
  googleCalendars: z.array(googleCalendarSchema).default([]),
  // Jeton du flux ICS public : vide = flux désactivé.
  feedToken: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .trim()
      .min(16, 'calendar.feedToken doit contenir au moins 16 caractères.')
      .optional(),
  ),
});

const companySectionSchema = z.object({
  address: z.string().trim().default('8 bis avenue Maurice'),
  postalCode: z.string().trim().default('93250'),
  city: z.string().trim().default('VILLEMOMBLE'),
  phone: z.string().trim().default('01 70 95 54 50'),
  email: z.string().trim().default('contact@greenflore.fr'),
  website: z.string().trim().default('www.greenflore.fr'),
});

const mailSectionSchema = z.object({
  enabled: z.boolean().default(false),
  host: z.string().trim().default(''),
  port: z.number().int().positive().max(65535).default(587),
  secure: z.boolean().default(false),
  user: z.string().trim().default(''),
  password: z.string().default(''),
  from: z.string().trim().default('Greenflore <contact@greenflore.fr>'),
});

const fileSchema = z.object({
  app: z.unknown().optional(),
  server: z.unknown().optional(),
  database: z.unknown().optional(),
  auth: z.unknown().optional(),
  calendar: z.unknown().optional(),
  company: z.unknown().optional(),
  mail: z.unknown().optional(),
});

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  isProduction: boolean;
  configPath: string;
  appName: string;
  timezone: string;
  baseUrl: string;
  host: string;
  port: number;
  databasePath: string;
  adminUsername: string;
  adminPassword: string | null;
  adminPasswordHash: string | null;
  sessionSecret: string;
  trustProxy: boolean;
  calendarUidDomain: string;
  defaultDurationMin: number;
  googleCalendars: Array<{ id: string; label: string }>;
  calendarFeedToken: string | null;
  company: {
    address: string;
    postalCode: string;
    city: string;
    phone: string;
    email: string;
    website: string;
  };
  mail: {
    enabled: boolean;
    host: string;
    port: number;
    secure: boolean;
    user: string;
    password: string;
    from: string;
  };
}

function assertTimezone(timezone: string): void {
  try {
    new Intl.DateTimeFormat('fr-FR', { timeZone: timezone }).format(new Date());
  } catch {
    throw new Error(`Fuseau horaire invalide : "${timezone}" (app.timezone).`);
  }
}

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value;
}

export function loadConfig(): AppConfig {
  const configPath = resolve(envValue('APP_CONFIG_PATH') ?? './config/app.yaml');

  let raw: string;
  try {
    raw = readFileSync(configPath, 'utf8');
  } catch {
    throw new Error(
      `Fichier de configuration introuvable : ${configPath}\n` +
        'Copie config/app.example.yaml vers config/app.yaml puis adapte les valeurs.',
    );
  }

  const file = fileSchema.parse(parseYaml(raw) ?? {});

  const app = appSectionSchema.parse(file.app ?? {});
  const server = serverSectionSchema.parse(file.server ?? {});
  const database = databaseSectionSchema.parse(file.database ?? {});
  const auth = authSectionSchema.parse(file.auth ?? {});
  const calendar = calendarSectionSchema.parse(file.calendar ?? {});
  const company = companySectionSchema.parse(file.company ?? {});
  const mail = mailSectionSchema.parse(file.mail ?? {});

  const rawEnv = envValue('NODE_ENV') ?? 'development';
  const env: AppConfig['env'] =
    rawEnv === 'production' || rawEnv === 'test' ? rawEnv : 'development';
  const isProduction = env === 'production';

  const appName = envValue('APP_NAME') ?? app.name;
  const timezone = envValue('APP_TIMEZONE') ?? app.timezone;
  assertTimezone(timezone);

  const baseUrl = (envValue('BASE_URL') ?? app.baseUrl).replace(/\/+$/, '');
  const host = envValue('HOST') ?? server.host;
  const port = envNumber('PORT') ?? server.port;
  const rawDatabasePath = envValue('DATABASE_PATH') ?? database.path;
  const databasePath = rawDatabasePath === ':memory:' ? ':memory:' : resolve(rawDatabasePath);

  const adminUsername = envValue('ADMIN_USERNAME') ?? auth.username;
  const adminPassword = emptyToUndefined(envValue('ADMIN_PASSWORD') ?? auth.password) ?? null;
  const adminPasswordHash =
    emptyToUndefined(envValue('ADMIN_PASSWORD_HASH') ?? auth.passwordHash) ?? null;
  const configuredSecret = emptyToUndefined(envValue('SESSION_SECRET') ?? auth.sessionSecret);
  const calendarFeedToken =
    emptyToUndefined(envValue('CALENDAR_FEED_TOKEN') ?? calendar.feedToken) ?? null;

  if (calendarFeedToken && calendarFeedToken.length < 16) {
    throw new Error('calendar.feedToken doit contenir au moins 16 caractères.');
  }

  if (isProduction && !adminPassword && !adminPasswordHash) {
    throw new Error(
      'En production, auth.password ou auth.passwordHash est obligatoire (voir README).',
    );
  }
  if (isProduction && (!configuredSecret || configuredSecret.length < 32)) {
    throw new Error(
      'En production, auth.sessionSecret est obligatoire (32 caractères minimum). ' +
        'Génère-le avec : openssl rand -hex 32',
    );
  }
  if (
    isProduction &&
    configuredSecret === 'dev-secret-a-remplacer-32-caracteres-minimum'
  ) {
    throw new Error(
      'auth.sessionSecret utilise encore la valeur d’exemple. ' +
        'Génère un secret avec : openssl rand -hex 32',
    );
  }
  if (isProduction && adminPassword === 'change-me') {
    throw new Error(
      'auth.password utilise encore la valeur d’exemple. ' +
        'Change-le ou utilise un hash : npm run hash-password -- "mon-mot-de-passe"',
    );
  }

  return {
    env,
    isProduction,
    configPath,
    appName,
    timezone,
    baseUrl,
    host,
    port,
    databasePath,
    adminUsername,
    adminPassword,
    adminPasswordHash,
    sessionSecret: configuredSecret ?? `dev-${randomBytes(24).toString('hex')}`,
    trustProxy: ['1', 'true'].includes((envValue('TRUST_PROXY') ?? '').toLowerCase()),
    calendarUidDomain: calendar.uidDomain,
    defaultDurationMin: calendar.defaultDurationMin,
    googleCalendars: calendar.googleCalendars,
    calendarFeedToken,
    company,
    mail,
  };
}

export const config = loadConfig();

export function publicUrl(path = '/'): string {
  return `${config.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}
