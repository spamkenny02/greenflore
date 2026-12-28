import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../logger.js';
import { ensureCsrfToken, getSession } from './auth.js';

function safeEqual(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a).digest();
  const digestB = createHash('sha256').update(b).digest();
  return timingSafeEqual(digestA, digestB);
}

/** Vérifie le jeton CSRF du corps de requête et rend la page 403 si besoin. */
export function checkCsrf(req: Request, res: Response): boolean {
  const token = ensureCsrfToken(req);
  const submitted =
    typeof req.body === 'object' && req.body !== null && typeof req.body._csrf === 'string'
      ? req.body._csrf
      : '';

  if (!submitted || !safeEqual(token, submitted)) {
    logger.warn(
      `CSRF refusé · ${req.method} ${req.originalUrl} · ip=${req.ip ?? 'inconnue'}` +
        ` · cookie=${req.headers.cookie ? 'présent' : 'absent'}` +
        ` · jeton=${submitted ? 'invalide' : 'manquant'}`,
    );
    res.status(403).render('error', {
      title: 'Session expirée',
      status: 403,
      message:
        'Le jeton de sécurité du formulaire est invalide ou expiré. Recharge la page puis réessaie.',
      hint: null,
    });
    return false;
  }

  return true;
}

/** Protection CSRF simple : jeton de session + champ caché dans chaque formulaire. */
export function csrfMiddleware(req: Request, res: Response, next: NextFunction): void {
  ensureCsrfToken(req);

  if (req.method === 'POST') {
    // Un corps multipart n'est pas encore parsé ici : la route d'import vérifie
    // le jeton juste après multer avec checkCsrf().
    if (req.is('multipart/form-data')) {
      next();
      return;
    }
    if (!checkCsrf(req, res)) return;
  }

  next();
}

export function isAuthenticated(req: Request): boolean {
  return Boolean(getSession(req).user);
}
