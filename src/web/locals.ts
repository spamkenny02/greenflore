import type { NextFunction, Request, Response } from 'express';
import type { AppContext } from '../context.js';
import type { Intervention } from '../types.js';
import { LICENSE_CATEGORIES, VEHICLE_TYPES } from '../types.js';
import { formatCents } from '../util/data.js';
import { CLIENT_KIND_LABELS } from '../util/client-kind.js';
import {
  formatDate,
  formatDateShort,
  formatDateTime,
  formatDayHeading,
  formatTime,
  humanDuration,
  isPast,
  relativeFromNow,
  toDateTimeInput,
} from '../util/dates.js';
import { statusMeta, phaseMeta } from '../util/status.js';
import { formatNumber, plural, truncate } from '../util/text.js';
import { can, canManageEmployee, ensureCsrfToken, getUser, takeFlash } from './auth.js';

export function createLocalsMiddleware(ctx: AppContext) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { config } = ctx;
    const sheetConfig = ctx.sheetConfig.get();
    const currentUser = getUser(req);

    res.locals.appName = config.appName;
    res.locals.currentUser = currentUser;
    res.locals.isAdmin = can(currentUser, 'admin');
    res.locals.canEdit = can(currentUser, 'edit');
    res.locals.canSendEmail = can(currentUser, 'send_client_email');
    res.locals.canWriteReport = can(currentUser, 'write_report');
    res.locals.currentPath = req.path;
    res.locals.query = req.query;
    res.locals.flash = takeFlash(req);
    res.locals.csrfToken = ensureCsrfToken(req);
    res.locals.year = new Date().getFullYear();
    res.locals.config = config;

    res.locals.env = {
      isProduction: config.isProduction,
      baseUrl: config.baseUrl,
      timezone: config.timezone,
      configPath: config.configPath,
      databasePath: config.databasePath,
      feedUrl: config.calendarFeedToken
        ? `${config.baseUrl}/planning/feed/${config.calendarFeedToken}`
        : null,
    };

    res.locals.formatDateTime = (iso: string | null | undefined) =>
      formatDateTime(iso, config.timezone);
    res.locals.formatDate = (iso: string | null | undefined) => formatDate(iso, config.timezone);
    res.locals.formatDateShort = (iso: string | null | undefined) =>
      formatDateShort(iso, config.timezone);
    res.locals.formatTime = (iso: string | null | undefined) => formatTime(iso, config.timezone);
    res.locals.formatDayHeading = (iso: string | null | undefined) =>
      formatDayHeading(iso, config.timezone);
    res.locals.toDateTimeInput = (iso: string | null | undefined) =>
      toDateTimeInput(iso, config.timezone);
    res.locals.relativeFromNow = (iso: string | null | undefined) => relativeFromNow(iso);
    res.locals.isPast = (iso: string | null | undefined) => isPast(iso);
    res.locals.humanDuration = humanDuration;
    res.locals.statusMeta = statusMeta;
    res.locals.phaseMeta = phaseMeta;
    res.locals.sheetConfig = sheetConfig;
    const clientRequired = ctx.clientFields.get();
    res.locals.clientRequired = clientRequired;
    res.locals.isClientFieldRequired = (kind: string, name: string) =>
      (clientRequired[kind as keyof typeof clientRequired] ?? []).includes(name);
    res.locals.workTypes = sheetConfig.workTypes;
    const employees = ctx.employees.list();
    res.locals.employees = employees;
    res.locals.canManageEmployee = (employeeId: number | null) =>
      canManageEmployee(currentUser, employeeId, employees);
    res.locals.employeeTones = [
      { value: 0, label: 'Jaune' },
      { value: 1, label: 'Rose' },
      { value: 2, label: 'Vert' },
      { value: 3, label: 'Bleu' },
      { value: 4, label: 'Violet' },
      { value: 5, label: 'Orange' },
    ];
    res.locals.licenseCategories = LICENSE_CATEGORIES;
    res.locals.vehicleTypes = VEHICLE_TYPES;
    res.locals.employeeFunctionMeta = {
      administrateur: 'Administrateur',
      conducteur_travaux: 'Conducteur de travaux',
      chef_equipe: "Chef d'équipe",
      ouvrier: 'Ouvrier',
      apprenti: 'Apprenti',
      autre: 'Autres',
    };
    res.locals.planningBlockMeta = {
      indisponibilite: 'Indisponibilité',
      deplacement: 'Déplacement professionnel',
      formation: 'Formation',
      fournitures: 'Achat de fournitures',
      autre: 'Autre',
    };
    res.locals.company = config.company;
    res.locals.formatCents = formatCents;
    res.locals.kindMeta = {
      particulier: { label: CLIENT_KIND_LABELS.particulier, tone: 'neutral' },
      entreprise: { label: CLIENT_KIND_LABELS.entreprise, tone: 'orange' },
      copropriete: { label: CLIENT_KIND_LABELS.copropriete, tone: 'lime' },
      institution: { label: CLIENT_KIND_LABELS.institution, tone: 'blue' },
    };
    res.locals.billingMeta = {
      none: { label: 'Non facturé', tone: 'neutral' },
      to_invoice: { label: 'À facturer', tone: 'orange' },
      paid: { label: 'Payé', tone: 'lime' },
    };
    res.locals.plural = plural;
    res.locals.formatNumber = formatNumber;
    res.locals.truncate = truncate;
    res.locals.googleCalendarUrl = (item: Intervention) => ctx.calendar.googleUrl(item);

    next();
  };
}
