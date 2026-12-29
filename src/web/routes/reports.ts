import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { AppContext } from '../../context.js';
import { errorMessage } from '../../errors.js';
import { logger } from '../../logger.js';
import { ALLOWED_IMAGE_TYPES } from '../../services/photo-storage.js';
import {
  blankVisitReportState,
  REPORT_DEMANDEURS,
  REPORT_KINDS,
  REPORT_PROBLEM_GROUPS,
  REPORT_PROPOSAL_ACTIONS,
  REPORT_PROPOSAL_PRIORITIES,
  REPORT_STATES,
  REPORT_TYPES,
  type VisitReportState,
} from '../../types.js';
import { visitReportStateSchema } from '../../validation.js';
import { can, getUser, setFlash } from '../auth.js';
import { checkCsrf } from '../csrf.js';
import { actor, parseId } from '../params.js';

function forbidden(res: Response): void {
  res.status(403).render('error', {
    title: 'Accès refusé',
    status: 403,
    message: "Tu n'as pas accès aux comptes rendus de visite.",
    hint: "Demande à un administrateur de cocher « Compte rendu » sur ton compte.",
  });
}

function notFound(res: Response): void {
  res.status(404).render('error', {
    title: 'Compte rendu introuvable',
    status: 404,
    message: "Ce compte rendu n'existe pas ou a été supprimé.",
    hint: null,
  });
}

function parseState(raw: string): VisitReportState {
  try {
    const parsed = visitReportStateSchema.parse(JSON.parse(raw));
    return { ...parsed, zones: parsed.zones.map((zone) => ({ ...zone, photos: [] })) };
  } catch {
    return blankVisitReportState();
  }
}

function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
});
const uploadPhotos = photoUpload.array('photos', 8);

function withPhotos(
  ctx: AppContext,
  reportId: number,
  state: VisitReportState,
): VisitReportState {
  const photos = ctx.reports.photos(reportId);
  const byZone = new Map<string, typeof photos>();
  for (const photo of photos) {
    const list = byZone.get(photo.zone_id) ?? [];
    list.push(photo);
    byZone.set(photo.zone_id, list);
  }
  return {
    ...state,
    zones: state.zones.map((zone) => ({ ...zone, photos: byZone.get(zone.id) ?? [] })),
  };
}

function reportSummary(report: {
  id: number;
  client_id: number | null;
  state: string;
  created_at: string;
  updated_at: string;
}) {
  const state = parseState(report.state);
  return {
    id: report.id,
    client: state.info.client || 'Compte rendu sans nom',
    address: state.info.adresse,
    date: state.info.date,
    visitor: state.info.visiteur,
    kind: state.info.kind,
    zoneCount: state.zones.length,
    proposalCount: state.props.length,
    createdAt: report.created_at,
    updatedAt: report.updated_at,
  };
}

export function reportsRouter(ctx: AppContext): Router {
  const router = Router();

  router.use((req: Request, res: Response, next: NextFunction) => {
    if (!can(getUser(req), 'write_report')) {
      forbidden(res);
      return;
    }
    next();
  });

  router.get('/reports', (_req: Request, res: Response) => {
    res.render('reports/index', {
      title: 'Comptes rendus de visite',
      active: 'reports',
      reports: ctx.reports.list().map(reportSummary),
    });
  });

  router.post('/reports', (req: Request, res: Response) => {
    const user = getUser(req);
    const employee = user?.employeeId ? ctx.employees.get(user.employeeId) : null;
    const state = blankVisitReportState(employee?.name ?? user?.username ?? '');
    const report = ctx.reports.create(JSON.stringify(state), null, user?.id ?? null);
    ctx.audit.log(actor(req), 'report.create', `compte rendu #${report.id}`);
    res.redirect(`/reports/${report.id}`);
  });

  router.get('/reports/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const report = id ? ctx.reports.get(id) : null;
    if (!report) {
      notFound(res);
      return;
    }

    const state = withPhotos(ctx, report.id, parseState(report.state));
    res.render('reports/wizard', {
      title: `Compte rendu · ${state.info.client || `#${report.id}`}`,
      active: 'reports',
      report: { id: report.id, client_id: report.client_id, updated_at: report.updated_at },
      state,
      stateJson: safeJson(state),
      constantsJson: safeJson({
        kinds: REPORT_KINDS,
        states: REPORT_STATES,
        types: REPORT_TYPES,
        problems: REPORT_PROBLEM_GROUPS,
        priorities: REPORT_PROPOSAL_PRIORITIES,
        actions: REPORT_PROPOSAL_ACTIONS,
        demandeurs: REPORT_DEMANDEURS,
      }),
      clientsJson: safeJson(
        ctx.clients.list().map((client) => ({
          id: client.id,
          name: client.display_name || client.name,
          address: [client.address, client.postal_code, client.city].filter(Boolean).join(' '),
        })),
      ),
      canSendEmail: can(getUser(req), 'send_client_email') && ctx.mail.isConfigured(),
      mailFrom: ctx.config.company.email,
    });
  });

  router.post('/reports/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const report = id ? ctx.reports.get(id) : null;
    if (!report) {
      notFound(res);
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawState = typeof body.state === 'string' ? body.state : JSON.stringify(body.state ?? {});
    let parsed;
    try {
      parsed = visitReportStateSchema.parse(JSON.parse(rawState));
    } catch {
      res.status(400).json({ ok: false, error: 'État du compte rendu invalide.' });
      return;
    }

    const clientId =
      typeof body.client_id === 'number' && Number.isSafeInteger(body.client_id) && body.client_id > 0
        ? body.client_id
        : typeof body.client_id === 'string' && /^\d+$/.test(body.client_id)
          ? Number(body.client_id)
          : null;
    if (clientId && !ctx.clients.get(clientId)) {
      res.status(400).json({ ok: false, error: 'Client introuvable.' });
      return;
    }

    const updated = ctx.reports.update(report.id, JSON.stringify(parsed), clientId);
    res.json({ ok: true, updatedAt: updated?.updated_at ?? report.updated_at });
  });

  router.post(
    '/reports/:id/photos',
    uploadPhotos,
    (req: Request, res: Response, next) => {
      if (!checkCsrf(req, res)) return;
      next();
    },
    (req: Request, res: Response) => {
      const id = parseId(req.params.id);
      const report = id ? ctx.reports.get(id) : null;
      if (!report) {
        notFound(res);
        return;
      }

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const zoneId = typeof req.body.zone_id === 'string' ? req.body.zone_id.trim().slice(0, 40) : '';
      const caption = typeof req.body.caption === 'string' ? req.body.caption.trim().slice(0, 200) : '';
      const saved = [];

      for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES[file.mimetype]) continue;
        const filename = ctx.photoStorage.save(file.buffer, file.mimetype);
        saved.push(
          ctx.reports.createPhoto(report.id, {
            zoneId,
            filename,
            originalName: file.originalname,
            mime: file.mimetype,
            size: file.size,
            caption,
          }),
        );
      }

      if (files.length > 0 && saved.length === 0) {
        res.status(400).json({ ok: false, error: 'Formats refusés : JPEG, PNG ou WebP uniquement.' });
        return;
      }

      ctx.audit.log(
        actor(req),
        'report.photo.create',
        `compte rendu #${report.id} · ${saved.length} photo(s)`,
      );
      res.json({ ok: true, photos: saved });
    },
  );

  router.get('/reports/:id/photos/:photoId', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const photoId = parseId(req.params.photoId);
    const report = id ? ctx.reports.get(id) : null;
    const photo = report && photoId ? ctx.reports.getPhoto(report.id, photoId) : null;
    if (!photo) {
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

  router.post('/reports/:id/photos/:photoId/caption', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const photoId = parseId(req.params.photoId);
    const report = id ? ctx.reports.get(id) : null;
    if (!report || !photoId || !ctx.reports.getPhoto(report.id, photoId)) {
      notFound(res);
      return;
    }

    const caption = typeof req.body.caption === 'string' ? req.body.caption.trim().slice(0, 200) : '';
    const updated = ctx.reports.updatePhotoCaption(report.id, photoId, caption);
    res.json({ ok: true, photo: updated });
  });

  router.post('/reports/:id/photos/:photoId/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const photoId = parseId(req.params.photoId);
    const report = id ? ctx.reports.get(id) : null;
    const photo = report && photoId ? ctx.reports.getPhoto(report.id, photoId) : null;
    if (!photo) {
      notFound(res);
      return;
    }

    ctx.reports.deletePhoto(photo.report_id, photo.id);
    ctx.photoStorage.delete(photo.filename);
    ctx.audit.log(
      actor(req),
      'report.photo.delete',
      `compte rendu #${photo.report_id} · photo #${photo.id}`,
    );
    res.json({ ok: true });
  });

  router.post('/reports/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const report = id ? ctx.reports.get(id) : null;
    if (!report) {
      setFlash(req, 'error', 'Compte rendu introuvable.');
      res.redirect('/reports');
      return;
    }

    for (const photo of ctx.reports.photos(report.id)) {
      ctx.photoStorage.delete(photo.filename);
    }
    ctx.reports.delete(report.id);
    ctx.audit.log(actor(req), 'report.delete', `compte rendu #${report.id}`);
    setFlash(req, 'success', 'Compte rendu supprimé.');
    res.redirect('/reports');
  });

  router.post('/reports/:id/mail', async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const report = id ? ctx.reports.get(id) : null;
    if (!report) {
      notFound(res);
      return;
    }
    if (!can(getUser(req), 'send_client_email') || !ctx.mail.isConfigured()) {
      res.status(403).json({ ok: false, error: "Envoi d'e-mail non autorisé ou SMTP non configuré." });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!to || !subject || !message) {
      res.status(400).json({ ok: false, error: 'Destinataire, objet et message sont obligatoires.' });
      return;
    }

    try {
      await ctx.mail.send({ to, subject, text: message });
      ctx.audit.log(actor(req), 'report.mail', `compte rendu #${report.id} → ${to}`);
      res.json({ ok: true });
    } catch (error) {
      logger.warn("Envoi du compte rendu impossible", error);
      res.status(502).json({ ok: false, error: errorMessage(error) });
    }
  });

  return router;
}
