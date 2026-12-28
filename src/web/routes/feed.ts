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

  return router;
}
