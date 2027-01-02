import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import type { AppContext } from '../../context.js';
import { errorMessage } from '../../errors.js';
import { logger } from '../../logger.js';
import { googleCalendarSubscriptionUrl } from '../../services/calendar-service.js';
import { CLIENT_FORM_FIELDS } from '../../services/client-fields-service.js';
import { publicUrl } from '../../config.js';
import { ALLOWED_IMAGE_TYPES } from '../../services/photo-storage.js';
import type { Employee, UserRole } from '../../types.js';
import { CLIENT_KINDS } from '../../util/client-kind.js';
import { hashPassword } from '../../util/passwords.js';
import { getUser, requireAdmin, setFlash } from '../auth.js';
import { checkCsrf } from '../csrf.js';
import {
  employeeFormValues,
  emptyEmployeeForm,
  parseEmployeeForm,
  parseVehicleForm,
  type EmployeeFormValues,
} from '../forms.js';
import { actor, parseId } from '../params.js';

function roleFrom(value: unknown): UserRole {
  return value === 'admin' || value === 'editor' ? value : 'viewer';
}

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
});
const uploadEmployeePhoto = photoUpload.single('photo');

/** Photo de vignette d'un collaborateur, accessible à tout utilisateur connecté. */
export function employeePhotoRouter(ctx: AppContext): Router {
  const router = Router();
  router.get('/employees/:id/photo', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    const filename = employee?.photo;
    const buffer = filename ? ctx.photoStorage.read(filename) : null;
    if (!employee || !buffer) {
      res.status(404).end();
      return;
    }

    const mime = filename!.endsWith('.png')
      ? 'image/png'
      : filename!.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  });
  return router;
}

export function adminRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get('/admin', (_req: Request, res: Response) => {
    res.render('admin/index', {
      title: 'Administration',
      active: 'admin',
      config: ctx.sheetConfig.get(),
      users: ctx.users.list(),
      vehicles: ctx.vehicles.list(),
      clientFields: ctx.clientFields.get(),
      clientFormFields: CLIENT_FORM_FIELDS,
      clientKinds: CLIENT_KINDS,
    });
  });

  router.post('/admin/client-required-fields', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const config: Record<string, string[]> = {};
    for (const kind of CLIENT_KINDS) {
      const prefix = `req_${kind}_`;
      config[kind] = CLIENT_FORM_FIELDS[kind]
        .map((field) => field.name)
        .filter((name) => body[`${prefix}${name}`] === 'on');
    }
    ctx.clientFields.save(config);
    ctx.audit.log(actor(req), 'admin.client_fields.update', 'champs obligatoires client mis à jour');
    setFlash(req, 'success', 'Champs obligatoires mis à jour (en orange dans le formulaire client).');
    res.redirect('/admin#champs-clients');
  });

  router.post('/admin/users', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (username.length < 3 || username.length > 40) {
        throw new Error('Identifiant : 3 à 40 caractères.');
      }
      if (password.length < 8) throw new Error('Mot de passe : 8 caractères minimum.');

      const user = ctx.users.create({
        username,
        passwordHash: hashPassword(password),
        role: roleFrom(body.role),
        canSendClientEmail: body.can_send_client_email === 'on',
        canWriteReport: body.can_write_report === 'on',
        active: true,
      });
      ctx.audit.log(actor(req), 'admin.user.create', `utilisateur #${user.id} · ${user.username}`);
      setFlash(req, 'success', `Utilisateur « ${user.username} » créé.`);
    } catch (error) {
      const message = errorMessage(error);
      setFlash(
        req,
        'error',
        /UNIQUE/i.test(message)
          ? 'Cet identifiant existe déjà.'
          : `Création impossible : ${message}`,
      );
    }
    res.redirect('/admin#utilisateurs');
  });

  router.post('/admin/users/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const target = id ? ctx.users.get(id) : null;
    if (!target) {
      setFlash(req, 'error', 'Utilisateur introuvable.');
      res.redirect('/admin#utilisateurs');
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const current = getUser(req);
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const role = roleFrom(body.role);
      const active = body.active === 'on';

      if (username.length < 3 || username.length > 40) {
        throw new Error('Identifiant : 3 à 40 caractères.');
      }
      if (password && password.length < 8) {
        throw new Error('Mot de passe : 8 caractères minimum.');
      }
      if (target.id === current?.id && (role !== 'admin' || !active)) {
        throw new Error('Tu ne peux pas retirer tes propres droits administrateur.');
      }
      if (
        target.role === 'admin' &&
        target.active &&
        (role !== 'admin' || !active) &&
        ctx.users.countAdmins() <= 1
      ) {
        throw new Error('Il doit rester au moins un administrateur actif.');
      }

      const updated = ctx.users.update(target.id, {
        username,
        role,
        canSendClientEmail: body.can_send_client_email === 'on',
        canWriteReport: body.can_write_report === 'on',
        active,
        passwordHash: password ? hashPassword(password) : null,
      });
      if (!updated) throw new Error('Utilisateur introuvable.');

      ctx.audit.log(
        actor(req),
        'admin.user.update',
        `utilisateur #${updated.id} · ${updated.username} · ${updated.role}`,
      );
      setFlash(req, 'success', `Utilisateur « ${updated.username} » mis à jour.`);
    } catch (error) {
      const message = errorMessage(error);
      setFlash(
        req,
        'error',
        /UNIQUE/i.test(message) ? 'Cet identifiant existe déjà.' : `Modification impossible : ${message}`,
      );
    }
    res.redirect('/admin#utilisateurs');
  });

  router.post('/admin/users/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const target = id ? ctx.users.get(id) : null;
    const current = getUser(req);
    if (!target) {
      setFlash(req, 'error', 'Utilisateur introuvable.');
    } else if (target.id === current?.id) {
      setFlash(req, 'error', 'Tu ne peux pas supprimer ton propre compte.');
    } else if (target.role === 'admin' && target.active && ctx.users.countAdmins() <= 1) {
      setFlash(req, 'error', 'Il doit rester au moins un administrateur actif.');
    } else {
      ctx.users.delete(target.id);
      ctx.audit.log(actor(req), 'admin.user.delete', `utilisateur #${target.id} · ${target.username}`);
      setFlash(req, 'success', `Utilisateur « ${target.username} » supprimé.`);
    }
    res.redirect('/admin#utilisateurs');
  });

  const renderEmployeeForm = (
    res: Response,
    options: {
      mode: 'new' | 'edit';
      employee: Employee | null;
      values: EmployeeFormValues;
      errors?: Record<string, string>;
      status?: number;
    },
  ): void => {
    res.status(options.status ?? 200).render('admin/employee-form', {
      title:
        options.mode === 'new'
          ? 'Nouveau collaborateur'
          : `Modifier · ${options.employee?.name ?? ''}`,
      active: 'admin',
      mode: options.mode,
      employee: options.employee,
      values: options.values,
      errors: options.errors ?? {},
      action:
        options.mode === 'new'
          ? '/admin/employees'
          : `/admin/employees/${options.employee?.id ?? ''}`,
      managers: ctx.employees
        .list()
        .filter((candidate) => candidate.id !== options.employee?.id),
      users: ctx.users.list(),
      googleCalendars: [
        ...ctx.config.googleCalendars.map((c) => ({ id: c.id, label: c.label })),
        ...(options.employee?.google_calendar_id &&
        !ctx.config.googleCalendars.some((c) => c.id === options.employee!.google_calendar_id)
          ? [{ id: options.employee.google_calendar_id, label: options.employee.google_calendar_id }]
          : []),
      ],
      feedToken: ctx.config.calendarFeedToken,
      publicUrl,
      googleCalendarSubscribeUrl: (calendarId: string, feedUrl: string) =>
        googleCalendarSubscriptionUrl(calendarId, feedUrl),
      mailConfigured: ctx.mail.isConfigured(),
    });
  };

  router.get('/admin/employees', (_req: Request, res: Response) => {
    res.render('admin/employees', {
      title: 'Collaborateurs',
      active: 'employees',
    });
  });

  router.get('/admin/employees/new', (_req: Request, res: Response) => {
    renderEmployeeForm(res, {
      mode: 'new',
      employee: null,
      values: emptyEmployeeForm(),
    });
  });

  router.get('/admin/employees/:id/edit', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    if (!employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    renderEmployeeForm(res, {
      mode: 'edit',
      employee,
      values: employeeFormValues(employee),
    });
  });

  router.post('/admin/employees', (req: Request, res: Response) => {
    const parsed = parseEmployeeForm(req.body as Record<string, unknown>);
    if (!parsed.input) {
      renderEmployeeForm(res, {
        mode: 'new',
        employee: null,
        values: parsed.values,
        errors: parsed.errors,
        status: 422,
      });
      return;
    }

    const employee = ctx.employees.create(parsed.input);
    ctx.audit.log(actor(req), 'admin.employee.create', `salarié #${employee.id} · ${employee.name}`);
    setFlash(req, 'success', `Collaborateur « ${employee.name} » ajouté.`);
    res.redirect('/admin/employees');
  });

  router.post('/admin/employees/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    if (!employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    const parsed = parseEmployeeForm(req.body as Record<string, unknown>);
    if (parseId(parsed.values.managerId) === employee.id) {
      parsed.errors.managerId = 'Un collaborateur ne peut pas être son propre responsable.';
    }

    if (!parsed.input || Object.keys(parsed.errors).length > 0) {
      renderEmployeeForm(res, {
        mode: 'edit',
        employee,
        values: parsed.values,
        errors: parsed.errors,
        status: 422,
      });
      return;
    }

    const updated = ctx.employees.update(employee.id, parsed.input);
    if (!updated) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    ctx.audit.log(actor(req), 'admin.employee.update', `salarié #${updated.id} · ${updated.name}`);
    setFlash(req, 'success', `Collaborateur « ${updated.name} » mis à jour.`);
    res.redirect('/admin/employees');
  });

  router.post('/admin/employees/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    if (!employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    if (employee.photo) ctx.photoStorage.delete(employee.photo);
    ctx.employees.delete(employee.id);
    ctx.audit.log(actor(req), 'admin.employee.delete', `salarié #${employee.id} · ${employee.name}`);
    setFlash(req, 'success', `Collaborateur « ${employee.name} » supprimé.`);
    res.redirect('/admin/employees');
  });

  router.post(
    '/admin/employees/:id/photo',
    uploadEmployeePhoto,
    (req: Request, res: Response, next) => {
      if (!checkCsrf(req, res)) return;
      next();
    },
    (req: Request, res: Response) => {
      const id = parseId(req.params.id);
      const employee = id ? ctx.employees.get(id) : null;
      const target = `/admin/employees/${id ?? ''}/edit#photo`;
      if (!employee) {
        setFlash(req, 'error', 'Collaborateur introuvable.');
        res.redirect('/admin/employees');
        return;
      }

      const file = req.file;
      if (!file) {
        setFlash(req, 'error', 'Choisis une photo avant d’enregistrer.');
        res.redirect(target);
        return;
      }
      if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
        setFlash(req, 'error', 'Formats acceptés : JPEG, PNG ou WebP.');
        res.redirect(target);
        return;
      }

      const filename = ctx.photoStorage.save(file.buffer, file.mimetype);
      ctx.employees.updatePhoto(employee.id, filename);
      if (employee.photo) ctx.photoStorage.delete(employee.photo);
      ctx.audit.log(actor(req), 'admin.employee.photo', `salarié #${employee.id} · vignette mise à jour`);
      setFlash(req, 'success', `Photo de « ${employee.name} » mise à jour.`);
      res.redirect(target);
    },
  );

  router.post('/admin/employees/:id/photo/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    if (!employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    if (employee.photo) {
      ctx.photoStorage.delete(employee.photo);
      ctx.employees.updatePhoto(employee.id, null);
      ctx.audit.log(actor(req), 'admin.employee.photo.delete', `salarié #${employee.id}`);
    }
    setFlash(req, 'success', 'Photo supprimée.');
    res.redirect(`/admin/employees/${employee.id}/edit#photo`);
  });

  router.post('/admin/vehicles', (req: Request, res: Response) => {
    const parsed = parseVehicleForm(req.body as Record<string, unknown>);
    if (!parsed.input) {
      setFlash(req, 'error', Object.values(parsed.errors)[0] ?? 'Véhicule invalide.');
      res.redirect('/admin#vehicules');
      return;
    }

    try {
      const vehicle = ctx.vehicles.create(parsed.input);
      ctx.audit.log(actor(req), 'admin.vehicle.create', `véhicule #${vehicle.id} · ${vehicle.registration}`);
      setFlash(req, 'success', `Véhicule « ${vehicle.registration} » ajouté.`);
    } catch (error) {
      const message = errorMessage(error);
      setFlash(
        req,
        'error',
        /UNIQUE/i.test(message) ? 'Cette immatriculation existe déjà.' : `Ajout impossible : ${message}`,
      );
    }
    res.redirect('/admin#vehicules');
  });

  router.post('/admin/vehicles/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const vehicle = id ? ctx.vehicles.get(id) : null;
    if (!vehicle) {
      setFlash(req, 'error', 'Véhicule introuvable.');
      res.redirect('/admin#vehicules');
      return;
    }

    const parsed = parseVehicleForm(req.body as Record<string, unknown>);
    if (!parsed.input) {
      setFlash(req, 'error', Object.values(parsed.errors)[0] ?? 'Véhicule invalide.');
      res.redirect('/admin#vehicules');
      return;
    }

    try {
      const updated = ctx.vehicles.update(vehicle.id, parsed.input);
      if (!updated) throw new Error('Véhicule introuvable.');
      ctx.audit.log(actor(req), 'admin.vehicle.update', `véhicule #${updated.id} · ${updated.registration}`);
      setFlash(req, 'success', `Véhicule « ${updated.registration} » mis à jour.`);
    } catch (error) {
      const message = errorMessage(error);
      setFlash(
        req,
        'error',
        /UNIQUE/i.test(message) ? 'Cette immatriculation existe déjà.' : `Modification impossible : ${message}`,
      );
    }
    res.redirect('/admin#vehicules');
  });

  router.post('/admin/vehicles/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const vehicle = id ? ctx.vehicles.get(id) : null;
    if (!vehicle) {
      setFlash(req, 'error', 'Véhicule introuvable.');
      res.redirect('/admin#vehicules');
      return;
    }

    ctx.vehicles.delete(vehicle.id);
    ctx.audit.log(actor(req), 'admin.vehicle.delete', `véhicule #${vehicle.id} · ${vehicle.registration}`);
    setFlash(req, 'success', `Véhicule « ${vehicle.registration} » supprimé.`);
    res.redirect('/admin#vehicules');
  });

  router.post('/admin/employees/:id/mail', async (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const employee = id ? ctx.employees.get(id) : null;
    if (!employee) {
      setFlash(req, 'error', 'Collaborateur introuvable.');
      res.redirect('/admin/employees');
      return;
    }

    const body = req.body as Record<string, unknown>;
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const allowed = [employee.email_pro, employee.email_personal].filter(
      (address): address is string => Boolean(address),
    );

    if (!to || !allowed.includes(to)) {
      setFlash(req, 'error', 'Adresse destinataire invalide.');
    } else if (!subject || !message) {
      setFlash(req, 'error', 'Objet et message sont obligatoires.');
    } else if (!ctx.mail.isConfigured()) {
      setFlash(req, 'error', 'SMTP non configuré : renseigne la section « mail ».');
    } else {
      try {
        await ctx.mail.send({ to, subject, text: message });
        ctx.audit.log(actor(req), 'admin.employee.mail', `collaborateur #${employee.id} → ${to}`);
        setFlash(req, 'success', `E-mail envoyé à ${to}.`);
      } catch (error) {
        logger.warn('Envoi e-mail collaborateur impossible', error);
        setFlash(req, 'error', `Envoi impossible : ${errorMessage(error)}`);
      }
    }

    res.redirect(`/admin/employees/${employee.id}/edit#mail-employe`);
  });

  router.post('/admin', (req: Request, res: Response) => {
    const raw = (req.body as Record<string, unknown>)?.config;
    try {
      if (typeof raw !== 'string') throw new Error('Configuration manquante.');
      const config = ctx.sheetConfig.save(JSON.parse(raw));
      ctx.audit.log(
        actor(req),
        'admin.sheet.update',
        `${config.workTypes.length} cases · ${config.sections.length} rubriques`,
      );
      setFlash(req, 'success', 'Fiche d’intervention mise à jour.');
    } catch (error) {
      setFlash(req, 'error', `Configuration invalide : ${errorMessage(error)}`);
    }
    res.redirect('/admin');
  });

  router.post('/admin/reset', (req: Request, res: Response) => {
    const config = ctx.sheetConfig.reset();
    ctx.audit.log(
      actor(req),
      'admin.sheet.reset',
      `${config.workTypes.length} cases par défaut`,
    );
    setFlash(req, 'success', 'Fiche d’intervention réinitialisée.');
    res.redirect('/admin');
  });

  return router;
}
