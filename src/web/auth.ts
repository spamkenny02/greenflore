import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AppContext } from '../context.js';
import type { Employee, UserRole } from '../types.js';

export interface FlashMessage {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  link?: { href: string; label: string };
}

export interface SessionUser {
  id: number;
  username: string;
  role: UserRole;
  canSendClientEmail: boolean;
  canWriteReport: boolean;
  employeeId: number | null;
}

export interface SessionData {
  user?: SessionUser;
  csrf?: string;
  flash?: FlashMessage;
}

export function getSession(req: Request): SessionData {
  return (req.session ?? {}) as unknown as SessionData;
}

export function getUser(req: Request): SessionUser | null {
  return getSession(req).user ?? null;
}

export function ensureCsrfToken(req: Request): string {
  const session = getSession(req);
  if (!session.csrf) {
    session.csrf = randomBytes(24).toString('base64url');
    (req.session as unknown as SessionData).csrf = session.csrf;
  }
  return session.csrf;
}

export function setFlash(
  req: Request,
  type: FlashMessage['type'],
  message: string,
  link?: FlashMessage['link'],
): void {
  const session = getSession(req);
  session.flash = { type, message, link };
  (req.session as unknown as SessionData).flash = session.flash;
}

export function takeFlash(req: Request): FlashMessage | null {
  const session = getSession(req);
  const flash = session.flash ?? null;
  if (flash) {
    delete session.flash;
    delete (req.session as unknown as SessionData).flash;
  }
  return flash;
}

export type Permission = 'admin' | 'edit' | 'send_client_email' | 'write_report';

export function can(user: SessionUser | null, permission: Permission): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'viewer') return false;
  if (permission === 'admin') return false;
  if (permission === 'send_client_email') return user.canSendClientEmail;
  if (permission === 'write_report') return user.canWriteReport;
  return true;
}

/**
 * Peut gérer le planning d'un collaborateur : admin, lui-même,
 * ou l'un de ses responsables (directs ou indirects).
 */
export function canManageEmployee(
  user: SessionUser | null,
  employeeId: number | null,
  employees: Employee[],
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!user.employeeId || employeeId === null) return false;
  if (employeeId === user.employeeId) return true;

  const byId = new Map(employees.map((employee) => [employee.id, employee]));
  let current = byId.get(employeeId);
  const seen = new Set<number>();

  while (current?.manager_id && !seen.has(current.manager_id)) {
    if (current.manager_id === user.employeeId) return true;
    seen.add(current.manager_id);
    current = byId.get(current.manager_id);
  }

  return false;
}

/** Vérifie la session, recharge l'utilisateur et rafraîchit ses droits. */
export function createRequireAuth(ctx: AppContext) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const sessionUser = getUser(req);
    if (!sessionUser) {
      const nextPath = encodeURIComponent(req.originalUrl || '/');
      res.redirect(`/login?next=${nextPath}`);
      return;
    }

    const record = ctx.users.get(sessionUser.id);
    if (!record || !record.active) {
      req.session = null;
      const nextPath = encodeURIComponent(req.originalUrl || '/');
      res.redirect(`/login?next=${nextPath}`);
      return;
    }

    const employee = ctx.employees.getByUserId(record.id);
    (req.session as unknown as SessionData).user = {
      id: record.id,
      username: record.username,
      role: record.role,
      canSendClientEmail:
        record.can_send_client_email || Boolean(employee?.can_send_client_email),
      canWriteReport: record.can_write_report,
      employeeId: employee?.id ?? null,
    };
    next();
  };
}

function forbidden(res: Response, message: string): void {
  res.status(403).render('error', {
    title: 'Accès refusé',
    status: 403,
    message,
    hint: "Demande à un administrateur de t'accorder les droits nécessaires.",
  });
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!can(getUser(req), 'admin')) {
    forbidden(res, "Cette page est réservée aux administrateurs.");
    return;
  }
  next();
}

export function requireSendPermission(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!can(getUser(req), 'send_client_email')) {
    forbidden(res, "Tu n'as pas le droit d'envoyer une fiche au client.");
    return;
  }
  next();
}

interface ThrottleEntry {
  failures: number;
  firstFailure: number;
  blockedUntil: number;
}

/** Limite les tentatives de connexion : 5 échecs / 15 minutes par IP. */
export class LoginThrottle {
  private readonly entries = new Map<string, ThrottleEntry>();
  private readonly windowMs = 15 * 60 * 1000;
  private readonly maxFailures = 5;

  constructor() {
    const timer = setInterval(() => this.cleanup(), 10 * 60 * 1000);
    timer.unref?.();
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const entry = this.entries.get(key);
    if (!entry) return { allowed: true, retryAfterSeconds: 0 };

    const now = Date.now();
    if (entry.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((entry.blockedUntil - now) / 1000),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  fail(key: string): void {
    const now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || now - entry.firstFailure > this.windowMs) {
      this.entries.set(key, { failures: 1, firstFailure: now, blockedUntil: 0 });
      return;
    }

    entry.failures += 1;
    if (entry.failures >= this.maxFailures) {
      entry.blockedUntil = now + this.windowMs;
    }
  }

  success(key: string): void {
    this.entries.delete(key);
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.blockedUntil < now && now - entry.firstFailure > this.windowMs) {
        this.entries.delete(key);
      }
    }
  }
}

export function safeNextPath(value: unknown): string {
  if (typeof value !== 'string') return '/';
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}
