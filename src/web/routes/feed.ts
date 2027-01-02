import { timingSafeEqual } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import type { AppContext } from '../../context.js';

function sameToken(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Flux ICS public, accessible sans session pour que Google Agenda puisse
 * s'y abonner. Protégé par un jeton long défini dans la configuration.
 */
export function feedRouter(ctx: AppContext): Router {
  const router = Router();

  router.get('/planning/feed/:token', (req: Request, res: Response) => {
    const expected = ctx.config.calendarFeedToken;
    const provided = typeof req.params.token === 'string' ? req.params.token : '';

    if (!expected || !provided || !sameToken(provided, expected)) {
      res.status(404).type('text/plain').send('Flux introuvable.');
      return;
    }

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="${ctx.calendar.fileName('flux')}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(ctx.calendar.toIcs(ctx.interventions.list({})));
  });

  /** Flux ICS d'un collaborateur, à abonner dans son agenda Google. */
  router.get('/planning/feed/employee/:id/:token', (req: Request, res: Response) => {
    const expected = ctx.config.calendarFeedToken;
    const provided = typeof req.params.token === 'string' ? req.params.token : '';
    if (!expected || !provided || !sameToken(provided, expected)) {
      res.status(404).type('text/plain').send('Flux introuvable.');
      return;
    }

    const employeeId = Number(req.params.id);
    const employee = Number.isSafeInteger(employeeId)
      ? ctx.employees.get(employeeId)
      : null;
    if (!employee || !employee.google_calendar_sync) {
      res.status(404).type('text/plain').send('Synchronisation non activée.');
      return;
    }

    const all = ctx.interventions.list({});
    const mine = all.filter(
      (item) =>
        item.assigned_employee_id === employee.id ||
        (item.workers ?? '').toLowerCase().includes(employee.name.toLowerCase()),
    );
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(ctx.calendar.toIcs(mine));
  });

  return router;
}
