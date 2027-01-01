import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Server } from 'node:http';
import cookieSession from 'cookie-session';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { AppContext } from '../context.js';
import { AppError, errorMessage } from '../errors.js';
import { logger } from '../logger.js';
import { can, createRequireAuth, getUser } from './auth.js';
import { csrfMiddleware, isAuthenticated } from './csrf.js';
import { createLocalsMiddleware } from './locals.js';
import { authRouter } from './routes/auth.js';
import { adminRouter, employeePhotoRouter } from './routes/admin.js';
import { clientsRouter } from './routes/clients.js';
import { dashboardRouter } from './routes/dashboard.js';
import { feedRouter } from './routes/feed.js';
import { planningRouter } from './routes/planning.js';
import { reportsRouter } from './routes/reports.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(MODULE_DIR, '../..');
const VIEWS_DIR = path.join(ROOT_DIR, 'views');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

export function createWebApp(ctx: AppContext): express.Express {
  const app = express();
  const httpsEnabled = ctx.config.baseUrl.startsWith('https://');

  app.disable('x-powered-by');
  if (ctx.config.trustProxy) app.set('trust proxy', 1);

  app.set('views', VIEWS_DIR);
  app.set('view engine', 'ejs');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'"],
          connectSrc: [
            "'self'",
            'https://api-adresse.data.gouv.fr',
            'https://data.geopf.fr',
          ],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: httpsEnabled ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: httpsEnabled ? { maxAge: 15552000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  app.use(
    express.static(PUBLIC_DIR, {
      maxAge: ctx.config.isProduction ? '7d' : 0,
      etag: true,
    }),
  );

  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(express.json({ limit: '2mb' }));

  app.use(
    cookieSession({
      name: '5cf.sid',
      keys: [ctx.config.sessionSecret],
      maxAge: 8 * 3600 * 1000,
      httpOnly: true,
      sameSite: 'lax',
      secure: httpsEnabled && ctx.config.isProduction,
      path: '/',
    }),
  );

  app.use(createLocalsMiddleware(ctx));
  app.use(csrfMiddleware);

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      app: ctx.config.appName,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(authRouter(ctx));

  // Flux public protégé par jeton : doit passer avant requireAuth.
  app.use(feedRouter(ctx));

  app.use(createRequireAuth(ctx));

  // ProxySame-origin vers l'API Adresse officielle (BAN) :
  // évite tout blocage réseau/CSP côté navigateur, sans clé API.
  app.get('/api/address/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 3) {
      res.json({ type: 'FeatureCollection', features: [] });
      return;
    }
    try {
      const response = await fetch(
        'https://api-adresse.data.gouv.fr/search/?limit=5&autocomplete=1&q=' +
          encodeURIComponent(q),
      );
      if (!response.ok) throw new Error('BAN indisponible');
      const data = (await response.json()) as {
        features?: Array<{ properties?: { postcode?: string } }>;
      };
      const features = (data.features ?? []).filter((feature) =>
        /^\d{5}$/.test(String(feature.properties?.postcode ?? '')),
      );
      res.json({ type: 'FeatureCollection', features });
    } catch {
      res.status(502).json({ type: 'FeatureCollection', features: [] });
    }
  });

  app.use(employeePhotoRouter(ctx));

  // Les comptes « lecteur » ne peuvent rien modifier.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      next();
      return;
    }
    if (!can(getUser(req), 'edit')) {
      res.status(403).render('error', {
        title: 'Accès refusé',
        status: 403,
        message: 'Ton compte est en lecture seule.',
        hint: "Demande à un administrateur de modifier ton rôle.",
      });
      return;
    }
    next();
  });
  app.use(dashboardRouter(ctx));
  app.use(planningRouter(ctx));
  app.use(reportsRouter(ctx));
  app.use(clientsRouter(ctx));
  app.use(adminRouter(ctx));

  app.use((req: Request, res: Response) => {
    if (isAuthenticated(req)) {
      res.status(404).render('error', {
        title: 'Page introuvable',
        status: 404,
        message: "La page demandée n'existe pas.",
        hint: null,
      });
      return;
    }
    res.redirect('/login');
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;

    const status = error instanceof AppError ? error.statusCode : 500;
    if (status >= 500) {
      logger.error(`Erreur web sur ${req.method} ${req.originalUrl}`, error);
    } else {
      logger.warn(`Requête refusée sur ${req.method} ${req.originalUrl} : ${errorMessage(error)}`);
    }

    res.status(status).render('error', {
      title: status >= 500 ? 'Erreur serveur' : 'Requête invalide',
      status,
      message:
        status >= 500
          ? 'Une erreur interne est survenue. Consulte les logs du serveur pour plus de détails.'
          : errorMessage(error),
      hint: error instanceof AppError ? (error.hint ?? null) : null,
    });
  });

  logger.debug(
    `Application web initialisée · vues=${VIEWS_DIR} · public=${PUBLIC_DIR} · fuseau=${ctx.config.timezone}`,
  );

  return app;
}

export function startWebServer(ctx: AppContext): Promise<Server> {
  const app = createWebApp(ctx);
  return new Promise((resolve, reject) => {
    const server = app.listen(ctx.config.port, ctx.config.host, () => {
      logger.info(
        `Dashboard disponible sur ${ctx.config.baseUrl} (écoute ${ctx.config.host}:${ctx.config.port})`,
      );
      resolve(server);
    });
    server.on('error', reject);
  });
}
