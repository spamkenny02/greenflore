import { randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import type { AppContext } from '../../context.js';
import { logger } from '../../logger.js';
import { verifyPassword } from '../../util/passwords.js';
import { getUser, LoginThrottle, safeNextPath, setFlash } from '../auth.js';

function renderLogin(
  res: Response,
  options: { error?: string | null; next: string; username: string; status?: number },
): void {
  res.set('Cache-Control', 'no-store');
  res.status(options.status ?? 200).render('login', {
    title: 'Connexion',
    error: options.error ?? null,
    next: options.next,
    username: options.username,
  });
}

export function authRouter(ctx: AppContext): Router {
  const router = Router();
  const throttle = new LoginThrottle();

  router.get('/login', (req: Request, res: Response) => {
    if (getUser(req)) {
      res.redirect('/');
      return;
    }

    renderLogin(res, { next: safeNextPath(req.query.next), username: '' });
  });

  router.post('/login', (req: Request, res: Response) => {
    const nextPath = safeNextPath(req.body?.next);
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const key = req.ip ?? 'unknown';

    const limit = throttle.check(key);
    if (!limit.allowed) {
      logger.warn(
        `Connexion bloquée (trop de tentatives) · ip=${key} · retry=${limit.retryAfterSeconds}s`,
      );
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      renderLogin(res, {
        status: 429,
        error: `Trop de tentatives. Réessaie dans ${Math.ceil(limit.retryAfterSeconds / 60)} minute(s).`,
        next: nextPath,
        username,
      });
      return;
    }

    const record = ctx.users.findByUsername(username);
    const validPassword = record ? verifyPassword(password, record.password_hash) : false;

    if (!record || !record.active || !validPassword) {
      throttle.fail(key);
      logger.warn(
        `Connexion refusée · ip=${key} · utilisateur="${username.slice(0, 80)}"` +
          ` · compte ${record ? (record.active ? 'actif' : 'désactivé') : 'inconnu'}` +
          ` · mot de passe ${validPassword ? 'ok' : 'invalide'}`,
      );
      renderLogin(res, {
        status: 401,
        error: 'Identifiant ou mot de passe incorrect.',
        next: nextPath,
        username,
      });
      return;
    }

    throttle.success(key);
    logger.info(`Connexion réussie · utilisateur="${record.username}" · ip=${key}`);
    const employee = ctx.employees.getByUserId(record.id);
    req.session = null;
    req.session = {
      user: {
        id: record.id,
        username: record.username,
        role: record.role,
        canSendClientEmail:
          record.can_send_client_email || Boolean(employee?.can_send_client_email),
        canWriteReport: record.can_write_report,
        employeeId: employee?.id ?? null,
      },
      csrf: randomBytes(24).toString('base64url'),
    };
    setFlash(req, 'success', 'Content de te revoir.');
    res.redirect(nextPath);
  });

  router.post('/logout', (req: Request, res: Response) => {
    req.session = null;
    res.redirect('/login');
  });

  return router;
}
