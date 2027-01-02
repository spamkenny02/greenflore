import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import type { AppContext } from '../../context.js';
import { errorMessage } from '../../errors.js';
import { logger } from '../../logger.js';
import { buildWeekPlanning, toneForEmployee } from '../../services/planning-service.js';
import { ALLOWED_IMAGE_TYPES } from '../../services/photo-storage.js';
import type {
  ChecklistItem,
  Client,
  Intervention,
  InterventionInput,
  InterventionStatus,
  PlanningBlock,
  Employee,
} from '../../types.js';
import {
  addMinutes,
  dateRangeBounds,
  dayBounds,
  dayKey,
  formatDateShort,
  formatDayHeading,
  formatTime,
  minutesOfDay,
  monthRange,
  parseDateTimeInput,
  toDateTimeInput,
  weekRange,
} from '../../util/dates.js';
import { isInterventionStatus } from '../../util/status.js';
import { escapeHtml } from '../../util/text.js';
import {
  canManageEmployee,
  getUser,
  requireSendPermission,
  setFlash,
} from '../auth.js';
import { checkCsrf } from '../csrf.js';
import {
  emptyInterventionForm,
  emptyPlanningBlockForm,
  interventionFormValues,
  parseInterventionForm,
  parsePlanningBlockForm,
  statusFromBody,
  type InterventionFormValues,
} from '../forms.js';
import { actor, parseId, queryText } from '../params.js';

interface DayGroup {
  key: string;
  label: string;
  items: Intervention[];
}

function groupByDay(items: Intervention[], zone: string): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const item of items) {
    const key = dayKey(item.scheduled_at, zone);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: formatDayHeading(item.scheduled_at, zone), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}

function notFound(res: Response): void {
  res.status(404).render('error', {
    title: 'Intervention introuvable',
    status: 404,
    message: "Cette intervention n'existe pas ou a été supprimée.",
    hint: null,
  });
}

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
});
const uploadPhotoFiles = photoUpload.array('photos', 8);

function uploadPhotos(req: Request, res: Response, next: () => void): void {
  uploadPhotoFiles(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    logger.warn('Upload de photos refusé', error);
    setFlash(
      req,
      'error',
      error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Photo trop volumineuse (8 Mo maximum par photo).'
        : 'Upload de photos impossible.',
    );
    res.redirect(`/interventions/${typeof req.params.id === 'string' ? req.params.id : ''}#photos`);
  });
}

function buildClientMail(
  ctx: AppContext,
  intervention: Intervention,
  client: Client,
): { subject: string; text: string; html: string } {
  const { timezone, appName, company } = ctx.config;
  const dateLabel = formatDateShort(intervention.scheduled_at, timezone);
  const timeLabel = `${formatTime(intervention.scheduled_at, timezone)} – ${formatTime(
    addMinutes(intervention.scheduled_at, intervention.duration_min),
    timezone,
  )}`;
  const detail = intervention.checklist.map(
    (item) => `${item.done ? '☑' : '☐'} ${item.label}`,
  );

  const blocks = [
    `Bonjour ${client.contact_name || client.name},`,
    `Voici le compte rendu de l'intervention du ${dateLabel} (${timeLabel}).`,
    intervention.objective ? `Objectif : ${intervention.objective}` : null,
    intervention.description ? `Description : ${intervention.description}` : null,
    intervention.observations ? `Observations : ${intervention.observations}` : null,
    detail.length > 0 ? `Détail :\n${detail.join('\n')}` : null,
    intervention.assigned_employee_name
      ? `Responsable : ${intervention.assigned_employee_name}`
      : null,
    `Cordialement,\n${appName}\n${company.phone} · ${company.email}`,
  ].filter((block): block is string => Boolean(block));

  const htmlBlocks = [
    `<p>Bonjour ${escapeHtml(client.contact_name || client.name)},</p>`,
    `<p>Voici le compte rendu de l'intervention du <strong>${escapeHtml(dateLabel)}</strong> (${escapeHtml(timeLabel)}).</p>`,
    intervention.objective
      ? `<p><strong>Objectif :</strong> ${escapeHtml(intervention.objective)}</p>`
      : '',
    intervention.description
      ? `<p><strong>Description :</strong> ${escapeHtml(intervention.description)}</p>`
      : '',
    intervention.observations
      ? `<p><strong>Observations :</strong> ${escapeHtml(intervention.observations)}</p>`
      : '',
    detail.length > 0
      ? `<ul>${detail.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`
      : '',
    intervention.assigned_employee_name
      ? `<p><strong>Responsable :</strong> ${escapeHtml(intervention.assigned_employee_name)}</p>`
      : '',
    `<p>Cordialement,<br>${escapeHtml(appName)}<br>${escapeHtml(company.phone)} · ${escapeHtml(company.email)}</p>`,
  ].filter(Boolean);

  return {
    subject: `Fiche d'intervention #${intervention.id} · ${dateLabel} · ${appName}`,
    text: blocks.join('\n\n'),
    html: htmlBlocks.join('\n'),
  };
}

/** Prénom seul ; initiale du nom si deux collaborateurs partagent le même prénom. */
export function reportWorkerOptions(employees: Employee[]): string[] {
  const active = employees.filter((employee) => employee.active && employee.show_on_report);
  const firstNameCounts = new Map<string, number>();
  for (const employee of active) {
    const first = (employee.first_name || employee.name).trim();
    const key = first.toLowerCase();
    firstNameCounts.set(key, (firstNameCounts.get(key) ?? 0) + 1);
  }
  return active.map((employee) => {
    const first = (employee.first_name || employee.name).trim();
    const initial = (employee.last_name || '').trim().charAt(0).toUpperCase();
    return firstNameCounts.get(first.toLowerCase())! > 1 && initial
      ? `${first} ${initial}.`
      : first;
  });
}

function renderInterventionForm(
  res: Response,
  ctx: AppContext,
  options: {
    mode: 'new' | 'edit';
    intervention: Intervention | null;
    values: InterventionFormValues;
    errors?: Record<string, string>;
    status?: number;
    partial?: 'modal-initial' | 'form-body';
    returnTo?: unknown;
  },
): void {
  const clients = ctx.clients.list();
  const view = options.partial ? `interventions/${options.partial}` : 'interventions/form';
  res.status(options.status ?? 200).render(view, {
    title:
      options.mode === 'new'
        ? 'Nouvelle intervention'
        : `Modifier · ${options.intervention?.title ?? ''}`,
    active: 'interventions',
    mode: options.mode,
    intervention: options.intervention,
    values: options.values,
    workerOptions: reportWorkerOptions(ctx.employees.list()),
    reportManagers: ctx.employees
      .list()
      .filter((employee) => employee.active && employee.can_fill_report)
      .map((employee) => employee.name),
    errors: options.errors ?? {},
    fromModal: Boolean(options.partial),
    returnTo: options.returnTo,
    action:
      options.mode === 'new'
        ? '/interventions'
        : `/interventions/${options.intervention?.id ?? ''}`,
    clients,
    clientsData: clients.map((client) => ({
      id: client.id,
      name: client.name,
      displayName: client.display_name,
      label: client.display_name || client.name,
      reference: client.reference,
      address: client.address,
      postalCode: client.postal_code,
      city: client.city,
      phone: client.phone,
      email: client.email,
      kind: client.kind,
    })),
  });
}

/** Complète le formulaire à partir du client choisi. */
function prepareBody(ctx: AppContext, raw: Record<string, unknown>): Record<string, unknown> {
  const body = { ...raw };

  // Repli sans JavaScript : select caché dans <noscript>, ou nom saisi à la main.
  if (!parseId(body.client_id) && body.client_id_fallback) {
    body.client_id = body.client_id_fallback;
  }
  // Nouvelle personne saisie directement depuis le planning (responsable).
  if (body.assigned_employee_id === '__new__' && typeof body.new_employee_name === 'string') {
    const name = body.new_employee_name.trim();
    if (name) {
      body.assigned_employee_id = '';
      const existing = typeof body.workers === 'string' ? body.workers.trim() : '';
      body.workers = existing ? `${existing}, ${name}` : name;
      body.responsible_name = name;
    }
  }
  if (!parseId(body.client_id) && typeof body.client_search === 'string') {
    const search = body.client_search.trim().toLowerCase();
    if (search) {
      const match = ctx.clients
        .list(search)
        .find(
          (client) =>
            client.name.toLowerCase() === search ||
            (client.display_name ?? '').toLowerCase() === search,
        );
      if (match) body.client_id = String(match.id);
    }
  }

  return body;
}

/** Retour au planning (semaine de l'intervention) pour les formulaires en fenêtre volante. */
function afterInterventionSave(
  body: Record<string, unknown>,
  scheduledAt: string,
  fallback: string,
  timezone: string,
): string {
  if (body.return_to === 'planning') {
    return `/planning?week=${weekRange(scheduledAt, timezone).key}`;
  }
  return fallback;
}

/** Crée un client à la volée si l'évènement saisit un nom de client inconnu. */
function ensureClientFromEvent(
  ctx: AppContext,
  body: Record<string, unknown>,
): number | null {
  const clientId = parseId(body.client_id);
  if (clientId && ctx.clients.get(clientId)) return clientId;

  const search = typeof body.client_search === 'string' ? body.client_search.trim() : '';
  if (!search) return null;

  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';

  // Découpe adresse complète « N°, rue, code postal, VILLE » si possible.
  const cpCity = address.match(/^(.*?)[,\s]+(\d{5})\s+([A-Za-zÀ-ÿ'’\-\s]+)$/);
  const street = cpCity && cpCity[1] ? cpCity[1].replace(/,\s*$/, '') : address;
  const postalCode = cpCity?.[2] ?? null;
  const city = cpCity?.[3] ? cpCity[3].trim().toUpperCase() : null;

  const created = ctx.clients.create({
    name: search,
    displayName: search,
    company: null,
    kind: 'particulier',
    email: email || null,
    phone: phone || null,
    address: street || null,
    postalCode,
    city,
    notes: null,
    reference: null,
    contractNumber: null,
    contractStartedOn: null,
    contractLastOn: null,
    sapStatus: null,
    visitsPerYear: null,
    estimatedMinutes: null,
    monthlyAmountCents: null,
    annualAmountCents: null,
    contractReviewOn: null,
    signedOn: null,
    remarks: null,
    contactName: null,
    contactRole: null,
    contactAddress: null,
  });
  ctx.audit.log('web', 'client.create.from_event', `client #${created.id} · ${created.name}`);
  return created.id;
}

/** Conserve l'état « fait » des points déjà cochés quand on réenregistre le formulaire. */
function mergeChecklistDone(
  existing: ChecklistItem[],
  incoming: ChecklistItem[],
): ChecklistItem[] {
  const done = new Map(existing.map((item) => [item.label, item.done]));
  return incoming.map((item) => ({ label: item.label, done: done.get(item.label) ?? false }));
}

/** Blocages (indisponibilité, vacances, formation…) des intervenants prévus. */
function scheduleConflicts(ctx: AppContext, input: InterventionInput): PlanningBlock[] {
  const ids: number[] = [];
  if (input.assignedEmployeeId) ids.push(input.assignedEmployeeId);

  const employees = ctx.employees.list();
  const workers = (input.workers ?? '')
    .split(/[,;]/)
    .map((worker) => worker.trim())
    .filter(Boolean);
  for (const worker of workers) {
    const match = employees.find(
      (employee) => employee.name.toLowerCase() === worker.toLowerCase(),
    );
    if (match) ids.push(match.id);
  }

  if (ids.length === 0) return [];
  return ctx.planningBlocks.findConflicts(
    ids,
    input.scheduledAt,
    addMinutes(input.scheduledAt, input.durationMin),
  );
}

export function planningRouter(ctx: AppContext): Router {
  const router = Router();
  const timezone = ctx.config.timezone;

  router.get('/planning', (req: Request, res: Response) => {
    const view = queryText(req, 'view') === 'month' ? 'month' : 'week';

    if (view === 'week') {
      const week = weekRange(queryText(req, 'week') || undefined, timezone);
      const interventions = ctx.interventions.list({ from: week.from, to: week.to });
      const employeeList = ctx.employees.list();
      const employeeTones = employeeList.map((employee) => ({
        name: employee.name,
        tone: employee.tone,
      }));
      const planning = buildWeekPlanning(
        interventions,
        week,
        timezone,
        employeeTones,
      );

      // Indisponibilités / déplacements pro, découpés par jour pour la grille.
      const weekBlocks = ctx.planningBlocks.listBetween(week.from, week.to);
      const blocksByDay: Record<
        string,
        Array<{
          id: number;
          title: string;
          type: string;
          reason: string | null;
          notes: string | null;
          employeeId: number | null;
          employeeName: string | null;
          tone: number;
          startMinutes: number;
          endMinutes: number;
          startsAtInput: string;
          endsAtInput: string;
        }>
      > = {};

      for (const block of weekBlocks) {
        for (const day of week.days) {
          const bounds = dayBounds(day.key, timezone);
          const start = Math.max(Date.parse(block.starts_at), Date.parse(bounds.from));
          const end = Math.min(Date.parse(block.ends_at), Date.parse(bounds.to));
          if (end <= start) continue;

          const startMinutes = minutesOfDay(new Date(start).toISOString(), timezone);
          const endMinutes =
            end >= Date.parse(bounds.to)
              ? 24 * 60
              : minutesOfDay(new Date(end).toISOString(), timezone);

          (blocksByDay[day.key] ??= []).push({
            id: block.id,
            title: block.title,
            type: block.type,
            reason: block.reason,
            notes: block.notes,
            employeeId: block.employee_id,
            employeeName: block.employee_name ?? null,
            tone: toneForEmployee(block.employee_name ?? null, employeeTones),
            startMinutes,
            endMinutes,
            startsAtInput: toDateTimeInput(block.starts_at, timezone),
            endsAtInput: toDateTimeInput(block.ends_at, timezone),
          });
        }
      }

      const quarter = 15 * 60 * 1000;
      const blockStart = new Date(Math.ceil(Date.now() / quarter) * quarter);
      const blockEnd = new Date(blockStart.getTime() + 60 * 60 * 1000);
      const blockForm = emptyPlanningBlockForm({
        startsAt: toDateTimeInput(blockStart.toISOString(), timezone),
        endsAt: toDateTimeInput(blockEnd.toISOString(), timezone),
      });

      res.render('planning/week', {
        title: 'Planning',
        active: 'planning',
        week,
        planning,
        weekBlocks,
        blocksByDay,
        blockForm,
        counts: ctx.interventions.counts(),
      });
      return;
    }

    const range = monthRange(queryText(req, 'month') || undefined, timezone);
    const statusParam = queryText(req, 'status');
    const status: InterventionStatus | undefined = isInterventionStatus(statusParam)
      ? statusParam
      : undefined;
    const clientId = parseId(req.query.client);

    const interventions = ctx.interventions.list({
      from: range.from,
      to: range.to,
      status,
      clientId: clientId ?? undefined,
    });

    res.render('planning/index', {
      title: 'Planning',
      active: 'planning',
      range,
      status: status ?? '',
      clientId: clientId ?? '',
      clients: ctx.clients.list(),
      interventions,
      groups: groupByDay(interventions, timezone),
      counts: ctx.interventions.counts(),
    });
  });

  router.get('/planning.ics', (req: Request, res: Response) => {
    const all = queryText(req, 'all') === '1';
    const weekParam = queryText(req, 'week');
    const week = weekParam ? weekRange(weekParam, timezone) : null;
    const range = monthRange(queryText(req, 'month') || undefined, timezone);
    const items = all
      ? ctx.interventions.list({})
      : week
        ? ctx.interventions.list({ from: week.from, to: week.to })
        : ctx.interventions.list({ from: range.from, to: range.to });
    const fileKey = all ? 'planning-complet' : week ? week.key : range.key;

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${ctx.calendar.fileName(fileKey)}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(ctx.calendar.toIcs(items));
  });

  router.post('/planning/blocks', (req: Request, res: Response) => {
    const parsed = parsePlanningBlockForm(
      req.body as Record<string, unknown>,
      timezone,
    );
    if (!parsed.input) {
      setFlash(req, 'error', Object.values(parsed.errors)[0] ?? 'Événement invalide.');
      res.redirect('/planning');
      return;
    }

    if (!canManageEmployee(getUser(req), parsed.input.employeeId, ctx.employees.list())) {
      setFlash(
        req,
        'error',
        'Tu ne peux gérer le planning que pour toi-même ou les collaborateurs dont tu es responsable.',
      );
      res.redirect('/planning');
      return;
    }

    const block = ctx.planningBlocks.create(parsed.input);
    ctx.audit.log(
      actor(req),
      'planning.block.create',
      `#${block.id} · ${block.type} · ${block.title}`,
    );
    setFlash(req, 'success', `« ${block.title} » ajouté au planning.`);
    const week = weekRange(dayKey(block.starts_at, timezone), timezone);
    res.redirect(`/planning?week=${week.key}`);
  });

  router.post('/planning/blocks/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const block = id ? ctx.planningBlocks.get(id) : null;
    if (!block) {
      setFlash(req, 'error', 'Événement introuvable.');
      res.redirect('/planning');
      return;
    }

    const parsed = parsePlanningBlockForm(req.body as Record<string, unknown>, timezone);
    if (!parsed.input) {
      setFlash(req, 'error', Object.values(parsed.errors)[0] ?? 'Événement invalide.');
      const week = weekRange(dayKey(block.starts_at, timezone), timezone);
      res.redirect(`/planning?week=${week.key}`);
      return;
    }

    const employees = ctx.employees.list();
    const user = getUser(req);
    if (
      !canManageEmployee(user, block.employee_id, employees) ||
      !canManageEmployee(user, parsed.input.employeeId, employees)
    ) {
      setFlash(req, 'error', 'Tu ne peux pas modifier cet événement.');
      const week = weekRange(dayKey(block.starts_at, timezone), timezone);
      res.redirect(`/planning?week=${week.key}`);
      return;
    }

    const updated = ctx.planningBlocks.update(block.id, parsed.input);
    if (!updated) {
      setFlash(req, 'error', 'Événement introuvable.');
      res.redirect('/planning');
      return;
    }

    ctx.audit.log(actor(req), 'planning.block.update', `#${updated.id} · ${updated.title}`);
    setFlash(req, 'success', `« ${updated.title} » modifié.`);
    const week = weekRange(dayKey(updated.starts_at, timezone), timezone);
    res.redirect(`/planning?week=${week.key}`);
  });

  router.post('/planning/vacations', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const employeeId = parseId(body.employee_id);
    const start = typeof body.start_date === 'string' ? body.start_date.trim() : '';
    const end = typeof body.end_date === 'string' ? body.end_date.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

    const bounds = dateRangeBounds(start, end, timezone);
    if (!bounds) {
      setFlash(req, 'error', 'Dates de vacances invalides.');
      res.redirect('/planning');
      return;
    }

    const employee = employeeId ? ctx.employees.get(employeeId) : null;
    if (employeeId && !employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/planning');
      return;
    }

    if (!canManageEmployee(getUser(req), employeeId, ctx.employees.list())) {
      setFlash(
        req,
        'error',
        'Tu ne peux poser des vacances que pour toi-même ou les collaborateurs dont tu es responsable.',
      );
      res.redirect('/planning');
      return;
    }

    const block = ctx.planningBlocks.create({
      employeeId: employeeId ?? null,
      type: 'indisponibilite',
      title: notes ? `Vacances · ${notes}` : 'Vacances',
      startsAt: bounds.from,
      endsAt: bounds.to,
      notes: null,
      reason: 'vacances',
    });

    const overlapping = ctx.interventions
      .list({ from: bounds.from, to: bounds.to })
      .filter((item) => {
        if (employeeId && item.assigned_employee_id === employeeId) return true;
        if (employee && (item.workers ?? '').toLowerCase().includes(employee.name.toLowerCase())) {
          return true;
        }
        return false;
      });

    ctx.audit.log(
      actor(req),
      'planning.vacation.create',
      `#${block.id} · ${employee?.name ?? 'équipe'} · ${start} → ${end}`,
    );
    setFlash(
      req,
      overlapping.length > 0 ? 'warning' : 'success',
      `Vacances enregistrées pour ${employee?.name ?? 'l’équipe'}.` +
        (overlapping.length > 0
          ? ` Attention : ${overlapping.length} intervention(s) déjà planifiée(s) sur cette période.`
          : ''),
    );
    const week = weekRange(dayKey(bounds.from, timezone), timezone);
    res.redirect(`/planning?week=${week.key}`);
  });

  router.post('/planning/blocks/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const block = id ? ctx.planningBlocks.get(id) : null;
    if (!block) {
      setFlash(req, 'error', 'Événement introuvable.');
      res.redirect('/planning');
      return;
    }

    if (!canManageEmployee(getUser(req), block.employee_id, ctx.employees.list())) {
      setFlash(req, 'error', 'Tu ne peux pas supprimer cet événement.');
      const week = weekRange(dayKey(block.starts_at, timezone), timezone);
      res.redirect(`/planning?week=${week.key}`);
      return;
    }

    ctx.planningBlocks.delete(block.id);
    ctx.audit.log(actor(req), 'planning.block.delete', `#${block.id} · ${block.title}`);

    const rawWeek = (req.body as Record<string, unknown>)?.week;
    const week =
      typeof rawWeek === 'string' && rawWeek
        ? weekRange(rawWeek, timezone)
        : weekRange(dayKey(block.starts_at, timezone), timezone);
    setFlash(req, 'success', `« ${block.title} » supprimé.`);
    res.redirect(`/planning?week=${week.key}`);
  });

  router.get('/interventions', (req: Request, res: Response) => {
    const tabParam = queryText(req, 'tab');
    const tab = tabParam === 'done' || tabParam === 'all' ? tabParam : 'planned';
    const status: InterventionStatus | undefined =
      tab === 'planned' ? 'planned' : tab === 'done' ? 'done' : undefined;
    const clientId = parseId(req.query.client);
    const search = queryText(req, 'q');

    res.render('interventions/index', {
      title: 'Interventions',
      active: 'interventions',
      tab,
      interventions: ctx.interventions.list({
        status,
        clientId: clientId ?? undefined,
        search,
        order: tab === 'planned' ? 'asc' : 'desc',
      }),
      clients: ctx.clients.list(),
      clientId: clientId ?? '',
      search,
      counts: ctx.interventions.counts(),
    });
  });

  router.get('/interventions/new', (req: Request, res: Response) => {
    const clientId = parseId(req.query.client);
    const selectedClient = clientId ? ctx.clients.get(clientId) : null;
    // Arrondit au prochain quart d'heure pour que le sélecteur affiche
    // bien 00 / 15 / 30 / 45.
    const quarter = 15 * 60 * 1000;
    const defaultStart = new Date(
      Math.ceil((Date.now() + 60 * 60 * 1000) / quarter) * quarter,
    );
    const values = emptyInterventionForm({
      scheduledAt: toDateTimeInput(defaultStart.toISOString(), timezone),
      durationMin: ctx.config.defaultDurationMin,
    });

    // Clic sur une plage du planning : préremplit la date/heure et 1 h par défaut.
    const at = queryText(req, 'at') || queryText(req, 'scheduled_at');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) {
      values.scheduledAt = at;
    }
    const duration = parseId(req.query.duration);
    if (duration && duration >= 15 && duration <= 1440) {
      values.durationMin = String(duration);
    }
    const objective = queryText(req, 'objective');
    if (objective) {
      values.objective = objective.slice(0, 300);
    }

    if (selectedClient) {
      values.clientId = String(selectedClient.id);
      values.clientSearch = selectedClient.display_name || selectedClient.name;
      values.address = [selectedClient.address, selectedClient.postal_code, selectedClient.city]
        .filter(Boolean)
        .join(' ');
    }

    const modal = queryText(req, 'modal') === '1';
    const view = queryText(req, 'view');
    const partial = modal
      ? view === 'bon'
        ? 'form-body'
        : 'modal-initial'
      : undefined;

    renderInterventionForm(res, ctx, {
      mode: 'new',
      intervention: null,
      values,
      partial,
    });
  });

  router.post('/interventions', (req: Request, res: Response) => {
    const rawBody = req.body as Record<string, unknown>;
    const resolvedClientId = ensureClientFromEvent(ctx, rawBody);
    const body = { ...rawBody, ...(resolvedClientId ? { client_id: String(resolvedClientId) } : {}) };
    const parsed = parseInterventionForm(
      prepareBody(ctx, body),
      timezone,
      ctx.sheetConfig.get(),
      ctx,
    );

    const errors = { ...parsed.errors };
    if (parsed.input && !ctx.clients.get(parsed.input.clientId)) {
      errors.clientId = 'Sélectionne un client existant.';
    }
    if (parsed.input && Object.keys(errors).length === 0) {
      const conflicts = scheduleConflicts(ctx, parsed.input);
      if (conflicts.length > 0) {
        errors.scheduledAt = `Créneau bloqué : ${conflicts
          .map((conflict) => `${conflict.employee_name ?? 'Collaborateur'} (${conflict.title})`)
          .join(', ')}.`;
      }
    }

    if (!parsed.input || Object.keys(errors).length > 0) {
      renderInterventionForm(res, ctx, {
        mode: 'new',
        intervention: null,
        values: parsed.values,
        errors,
        returnTo: rawBody.return_to,
        status: 422,
      });
      return;
    }

    const intervention = ctx.interventions.create(parsed.input);
    ctx.audit.log(
      actor(req),
      'intervention.create',
      `intervention #${intervention.id} · ${intervention.title}`,
    );
    setFlash(req, 'success', `Intervention « ${intervention.title} » planifiée.`);
    res.redirect(
      afterInterventionSave(
        req.body as Record<string, unknown>,
        intervention.scheduled_at,
        `/interventions/${intervention.id}`,
        timezone,
      ),
    );
  });

  router.get('/interventions/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    res.render('interventions/show', {
      title: intervention.title,
      active: 'interventions',
      intervention,
      client: ctx.clients.get(intervention.client_id),
      photos: ctx.photos.listByIntervention(intervention.id),
      mailConfigured: ctx.mail.isConfigured(),
    });
  });

  router.get('/interventions/:id/edit', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const modal = queryText(req, 'modal') === '1';
    const view = queryText(req, 'view');
    const partial = modal
      ? view === 'bon'
        ? 'form-body'
        : 'modal-initial'
      : undefined;

    renderInterventionForm(res, ctx, {
      mode: 'edit',
      intervention,
      partial,
      values: interventionFormValues(
        intervention,
        timezone,
        ctx.sheetConfig.get().workTypes,
        ctx.employees.active().map((employee) => employee.name),
      ),
    });
  });

  router.post('/interventions/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const parsed = parseInterventionForm(
      prepareBody(ctx, req.body as Record<string, unknown>),
      timezone,
      ctx.sheetConfig.get(),
      ctx,
    );
    if (parsed.input) {
      parsed.input.checklist = mergeChecklistDone(intervention.checklist, parsed.input.checklist);
    }
    const errors = { ...parsed.errors };
    if (parsed.input && !ctx.clients.get(parsed.input.clientId)) {
      errors.clientId = 'Sélectionne un client existant.';
    }
    if (parsed.input && Object.keys(errors).length === 0) {
      const conflicts = scheduleConflicts(ctx, parsed.input);
      if (conflicts.length > 0) {
        errors.scheduledAt = `Créneau bloqué : ${conflicts
          .map((conflict) => `${conflict.employee_name ?? 'Collaborateur'} (${conflict.title})`)
          .join(', ')}.`;
      }
    }

    if (!parsed.input || Object.keys(errors).length > 0) {
      renderInterventionForm(res, ctx, {
        mode: 'edit',
        intervention,
        values: parsed.values,
        errors,
        returnTo: (req.body as Record<string, unknown>).return_to,
        status: 422,
      });
      return;
    }

    const updated = ctx.interventions.update(intervention.id, parsed.input);
    if (!updated) {
      notFound(res);
      return;
    }

    ctx.audit.log(
      actor(req),
      'intervention.update',
      `intervention #${updated.id} · ${updated.title}`,
    );
    setFlash(req, 'success', `Intervention « ${updated.title} » mise à jour.`);
    res.redirect(
      afterInterventionSave(
        req.body as Record<string, unknown>,
        updated.scheduled_at,
        `/interventions/${updated.id}`,
        timezone,
      ),
    );
  });

  router.post('/interventions/:id/status', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const status = statusFromBody(req.body as Record<string, unknown>);
    if (!status) {
      setFlash(req, 'error', 'Statut invalide.');
      res.redirect(`/interventions/${intervention.id}`);
      return;
    }

    ctx.interventions.setStatus(intervention.id, status);
    ctx.audit.log(
      actor(req),
      'intervention.status',
      `intervention #${intervention.id} · ${status}`,
    );
    setFlash(req, 'success', `Statut mis à jour : ${status}.`);
    res.redirect(`/interventions/${intervention.id}`);
  });

  router.post('/interventions/:id/move', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      res.status(404).json({ ok: false, error: 'Intervention introuvable.' });
      return;
    }

    const raw = (req.body as Record<string, unknown>)?.scheduled_at;
    const scheduledAt = typeof raw === 'string' ? parseDateTimeInput(raw, timezone) : null;
    if (!scheduledAt) {
      res.status(422).json({ ok: false, error: 'Date invalide.' });
      return;
    }

    const updated = ctx.interventions.reschedule(intervention.id, scheduledAt);
    if (!updated) {
      res.status(500).json({ ok: false, error: 'Déplacement impossible.' });
      return;
    }

    ctx.audit.log(
      actor(req),
      'intervention.move',
      `intervention #${intervention.id} · ${intervention.scheduled_at} → ${scheduledAt}`,
    );
    res.json({
      ok: true,
      scheduledAt: updated.scheduled_at,
      date: formatDateShort(updated.scheduled_at, timezone),
      time: formatTime(updated.scheduled_at, timezone),
    });
  });

  router.post('/interventions/:id/resize', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      res.status(404).json({ ok: false, error: 'Intervention introuvable.' });
      return;
    }

    const raw = (req.body as Record<string, unknown>)?.duration_min;
    const duration = typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN;
    if (!Number.isInteger(duration) || duration < 15 || duration > 1440) {
      res.status(422).json({ ok: false, error: 'Durée invalide (15 à 1440 minutes).' });
      return;
    }

    const updated = ctx.interventions.resize(intervention.id, duration);
    if (!updated) {
      res.status(500).json({ ok: false, error: 'Redimensionnement impossible.' });
      return;
    }

    ctx.audit.log(
      actor(req),
      'intervention.resize',
      `intervention #${intervention.id} · ${intervention.duration_min} → ${duration} min`,
    );
    res.json({ ok: true, durationMin: updated.duration_min });
  });

  router.post('/interventions/:id/billing', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const raw = (req.body as Record<string, unknown>)?.billing_status;
    const status = raw === 'to_invoice' || raw === 'paid' || raw === 'none' ? raw : null;
    if (!status) {
      setFlash(req, 'error', 'Statut de facturation invalide.');
      res.redirect(`/interventions/${intervention.id}`);
      return;
    }

    ctx.interventions.setBillingStatus(intervention.id, status);
    ctx.audit.log(
      actor(req),
      'intervention.billing',
      `intervention #${intervention.id} · ${intervention.billing_status} → ${status}`,
    );
    const labels = { none: 'non facturé', to_invoice: 'à facturer', paid: 'payé' } as const;
    setFlash(req, 'success', `Facturation mise à jour : ${labels[status]}.`);
    res.redirect(`/interventions/${intervention.id}`);
  });

  router.post('/interventions/:id/send', requireSendPermission, async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    const client = intervention ? ctx.clients.get(intervention.client_id) : null;
    if (!intervention || !client) {
      notFound(res);
      return;
    }

    if (!client.email) {
      setFlash(req, 'error', 'Aucun e-mail renseigné sur la fiche client.');
      res.redirect(`/interventions/${intervention.id}`);
      return;
    }
    if (!ctx.mail.isConfigured()) {
      setFlash(
        req,
        'error',
        'SMTP non configuré : renseigne la section « mail » de config/app.yaml.',
      );
      res.redirect(`/interventions/${intervention.id}`);
      return;
    }

    try {
      const message = buildClientMail(ctx, intervention, client);
      await ctx.mail.send({ to: client.email, ...message });
      ctx.interventions.markSent(intervention.id);
      ctx.audit.log(
        actor(req),
        'intervention.send',
        `intervention #${intervention.id} → ${client.email}`,
      );
      setFlash(req, 'success', `Fiche envoyée à ${client.email}.`);
    } catch (error) {
      logger.warn('Envoi de la fiche au client impossible', error);
      setFlash(req, 'error', `Envoi impossible : ${errorMessage(error)}`);
    }
    res.redirect(`/interventions/${intervention.id}`);
  });

  router.post(
    '/interventions/:id/photos',
    uploadPhotos,
    (req: Request, res: Response, next) => {
      if (!checkCsrf(req, res)) return;
      next();
    },
    (req: Request, res: Response) => {
      const id = parseId(req.params.id);
      const intervention = id ? ctx.interventions.get(id) : null;
      if (!intervention) {
        notFound(res);
        return;
      }

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        setFlash(req, 'error', 'Choisis au moins une photo.');
        res.redirect(`/interventions/${intervention.id}#photos`);
        return;
      }

      let saved = 0;
      for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES[file.mimetype]) continue;
        const filename = ctx.photoStorage.save(file.buffer, file.mimetype);
        ctx.photos.create(intervention.id, {
          filename,
          originalName: file.originalname,
          mime: file.mimetype,
          size: file.size,
        });
        saved += 1;
      }

      if (saved > 0) {
        ctx.audit.log(
          actor(req),
          'intervention.photo.create',
          `intervention #${intervention.id} · ${saved} photo(s)`,
        );
        setFlash(req, 'success', `${saved} photo(s) ajoutée(s) au compte rendu.`);
      } else {
        setFlash(req, 'error', 'Formats refusés : utilise JPEG, PNG ou WebP.');
      }
      res.redirect(`/interventions/${intervention.id}#photos`);
    },
  );

  router.get('/interventions/:id/photos/:photoId', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const photoId = parseId(req.params.photoId);
    const intervention = id ? ctx.interventions.get(id) : null;
    const photo = photoId ? ctx.photos.get(photoId) : null;
    if (!intervention || !photo || photo.intervention_id !== intervention.id) {
      notFound(res);
      return;
    }

    const buffer = ctx.photoStorage.read(photo.filename);
    if (!buffer) {
      notFound(res);
      return;
    }

    res.setHeader('Content-Type', photo.mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  });

  router.post('/interventions/:id/photos/:photoId/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const photoId = parseId(req.params.photoId);
    const intervention = id ? ctx.interventions.get(id) : null;
    const photo = photoId ? ctx.photos.get(photoId) : null;
    if (!intervention || !photo || photo.intervention_id !== intervention.id) {
      notFound(res);
      return;
    }

    ctx.photos.delete(photo.id);
    ctx.photoStorage.delete(photo.filename);
    ctx.audit.log(
      actor(req),
      'intervention.photo.delete',
      `intervention #${intervention.id} · photo #${photo.id}`,
    );
    setFlash(req, 'success', 'Photo supprimée.');
    res.redirect(`/interventions/${intervention.id}#photos`);
  });

  router.post('/interventions/:id/checklist', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const index = Number.parseInt(String((req.body as Record<string, unknown>).index ?? ''), 10);
    if (!Number.isInteger(index) || index < 0) {
      setFlash(req, 'error', 'Élément de checklist invalide.');
      res.redirect(`/interventions/${intervention.id}`);
      return;
    }

    ctx.interventions.toggleChecklist(intervention.id, index);
    res.redirect(`/interventions/${intervention.id}`);
  });

  router.post('/interventions/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    const photoFiles = ctx.photos.listByIntervention(intervention.id);
    ctx.interventions.delete(intervention.id);
    for (const photo of photoFiles) ctx.photoStorage.delete(photo.filename);
    ctx.audit.log(
      actor(req),
      'intervention.delete',
      `intervention #${intervention.id} · ${intervention.title}`,
    );
    setFlash(req, 'success', `Intervention « ${intervention.title} » supprimée.`);
    res.redirect('/planning');
  });

  router.get('/interventions/:id/export.ics', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const intervention = id ? ctx.interventions.get(id) : null;
    if (!intervention) {
      notFound(res);
      return;
    }

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${ctx.calendar.fileName(`intervention-${intervention.id}`)}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(ctx.calendar.toIcs([intervention]));
  });

  return router;
}
