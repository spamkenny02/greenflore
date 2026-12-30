import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { AppContext } from '../../context.js';
import { errorMessage } from '../../errors.js';
import { logger } from '../../logger.js';
import { buildClientsWorkbook, listClientFileSheets, parseClientFile, type ClientImportResult } from '../../services/client-xlsx.js';
import type { Client, ClientContact } from '../../types.js';
import { isClientKind } from '../../util/client-kind.js';
import { setFlash } from '../auth.js';
import { checkCsrf } from '../csrf.js';
import {
  clientFormValues,
  emptyClientForm,
  parseClientForm,
  parseContactForm,
  type ClientFormValues,
} from '../forms.js';
import { actor, parseId, parseIds, queryText } from '../params.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
const uploadFile = upload.single('file');

function uploadSingle(req: Request, res: Response, next: NextFunction): void {
  uploadFile(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    logger.warn('Upload du fichier client refusé', error);
    setFlash(
      req,
      'error',
      error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Fichier trop volumineux (10 Mo maximum).'
        : 'Upload impossible.',
    );
    res.redirect('/clients/import');
  });
}

function notFound(res: Response): void {
  res.status(404).render('error', {
    title: 'Client introuvable',
    status: 404,
    message: "Ce client n'existe pas ou a été supprimé.",
    hint: null,
  });
}

function renderForm(
  res: Response,
  options: {
    mode: 'new' | 'edit';
    client: Client | null;
    values: ClientFormValues;
    contacts?: ClientContact[];
    errors?: Record<string, string>;
    status?: number;
  },
): void {
  res.status(options.status ?? 200).render('clients/form', {
    title: options.mode === 'new' ? 'Nouveau client' : `Modifier · ${options.client?.name ?? ''}`,
    active: 'clients',
    mode: options.mode,
    client: options.client,
    contacts: options.contacts ?? [],
    values: options.values,
    errors: options.errors ?? {},
    action: options.mode === 'new' ? '/clients' : `/clients/${options.client?.id ?? ''}`,
  });
}

export function clientsRouter(ctx: AppContext): Router {
  const router = Router();

  const parseClientBody = (body: Record<string, unknown>) => {
    const kind = typeof body.kind === 'string' && isClientKind(body.kind) ? body.kind : 'particulier';
    return parseClientForm(body, ctx.clientFields.get()[kind] ?? []);
  };

  const applyImport = (
    req: Request,
    filename: string,
    result: ClientImportResult,
    replace: boolean,
  ): { clients: number; contacts: number; warnings: number; deleted: number } => {
    let createdClients = 0;
    let createdContacts = 0;
    let deletedClients = 0;

    ctx.db.exec('BEGIN');
    try {
      if (replace) deletedClients = ctx.clients.deleteAll();
      for (const record of result.clients) {
        const client = ctx.clients.create(record.client);
        createdClients += 1;
        for (const contact of record.contacts) {
          ctx.contacts.create(client.id, contact);
          createdContacts += 1;
        }
      }
      ctx.db.exec('COMMIT');
    } catch (error) {
      ctx.db.exec('ROLLBACK');
      throw error;
    }

    for (const warning of result.warnings.slice(0, 30)) {
      logger.warn(`Import clients · ${warning}`);
    }
    ctx.audit.log(
      actor(req),
      'client.import',
      `${createdClients} clients · ${createdContacts} contacts · ${filename}` +
        (replace ? ` · remplacement (${deletedClients} supprimés)` : ''),
    );

    return {
      clients: createdClients,
      contacts: createdContacts,
      warnings: result.warnings.length,
      deleted: deletedClients,
    };
  };

  const flashImport = (
    req: Request,
    filename: string,
    summary: { clients: number; contacts: number; warnings: number; deleted: number },
  ): void => {
    const warningText =
      summary.warnings > 0
        ? ` ${summary.warnings} avertissement(s) : voir les logs du serveur.`
        : '';
    const replaceText =
      summary.deleted > 0
        ? `Base remplacée (${summary.deleted} client(s) supprimé(s)) : `
        : '';
    setFlash(
      req,
      summary.clients > 0 ? 'success' : 'warning',
      `${replaceText}${summary.clients} client(s) et ${summary.contacts} contact(s) importés depuis « ${filename} ».${warningText}`,
    );
  };

  router.get('/clients', (req: Request, res: Response) => {
    const search = queryText(req, 'q');
    const kindParam = queryText(req, 'kind');
    const kind = isClientKind(kindParam) ? kindParam : '';
    const clients = ctx.clients.list(search, kind || undefined);

    // Regroupe les contacts supplémentaires pour les afficher dans la liste.
    const allContacts = ctx.contacts.listByClientIds(clients.map((client) => client.id));
    const contactsByClient: Record<number, ClientContact[]> = {};
    for (const contact of allContacts) {
      (contactsByClient[contact.client_id] ??= []).push(contact);
    }

    res.render('clients/index', {
      title: 'Clients',
      active: 'clients',
      clients,
      contactsByClient,
      search,
      kind,
    });
  });

  router.get('/clients/new', (_req: Request, res: Response) => {
    renderForm(res, { mode: 'new', client: null, values: emptyClientForm() });
  });

  router.post('/clients', (req: Request, res: Response) => {
    const parsed = parseClientBody(req.body as Record<string, unknown>);

    if (!parsed.input) {
      renderForm(res, {
        mode: 'new',
        client: null,
        values: parsed.values,
        errors: parsed.errors,
        status: 422,
      });
      return;
    }

    const client = ctx.clients.create(parsed.input);
    ctx.audit.log(actor(req), 'client.create', `client #${client.id} · ${client.name}`);
    setFlash(req, 'success', `Client « ${client.name} » créé.`);
    res.redirect(`/clients/${client.id}`);
  });

  router.get('/clients/import', (_req: Request, res: Response) => {
    res.render('clients/import', {
      title: 'Importer le fichier client',
      active: 'clients',
    });
  });

  router.post(
    '/clients/import',
    uploadSingle,
    (req: Request, res: Response, next) => {
      if (!checkCsrf(req, res)) return;
      next();
    },
    async (req: Request, res: Response) => {
      const file = req.file;
      if (!file) {
        setFlash(req, 'error', 'Choisis un fichier XLSX ou CSV à importer.');
        res.redirect('/clients/import');
        return;
      }
      if (!/\.(xlsx|xlsm|csv)$/i.test(file.originalname)) {
        setFlash(req, 'error', 'Format refusé : utilise un fichier .xlsx, .xlsm ou .csv.');
        res.redirect('/clients/import');
        return;
      }

      try {
        // On valide le fichier, on le stocke temporairement, puis on demande
        // confirmation (feuille XLSX, mode ajout/remplacement).
        await listClientFileSheets(file.buffer, file.originalname);
        const staged = ctx.staging.save(file.buffer, file.originalname);
        res.redirect(`/clients/import/${staged.token}`);
      } catch (error) {
        logger.warn('Import du fichier client refusé', error);
        setFlash(req, 'error', `Import impossible : ${errorMessage(error)}`);
        res.redirect('/clients/import');
      }
    },
  );

  router.get('/clients/import/:token', async (req: Request, res: Response) => {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    const staged = ctx.staging.load(token);
    if (!staged) {
      setFlash(req, 'error', 'Import expiré ou introuvable. Recommence l’envoi du fichier.');
      res.redirect('/clients/import');
      return;
    }

    try {
      const isCsv = /\.csv$/i.test(staged.originalName);
      const sheets = isCsv
        ? []
        : await listClientFileSheets(staged.buffer, staged.originalName);
      const defaultSheet =
        sheets.find((sheet) => sheet.toLowerCase() === 'clients') ?? sheets[0] ?? '';
      res.render('clients/import-sheet', {
        title: "Confirmer l'import",
        active: 'clients',
        token,
        originalName: staged.originalName,
        isCsv,
        sheets,
        defaultSheet,
      });
    } catch (error) {
      ctx.staging.delete(token);
      logger.warn('Lecture des feuilles impossible', error);
      setFlash(req, 'error', `Fichier illisible : ${errorMessage(error)}`);
      res.redirect('/clients/import');
    }
  });

  router.post('/clients/import/:token', async (req: Request, res: Response) => {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    const staged = ctx.staging.load(token);
    if (!staged) {
      setFlash(req, 'error', 'Import expiré ou introuvable. Recommence l’envoi du fichier.');
      res.redirect('/clients/import');
      return;
    }

    const body = req.body as Record<string, unknown>;
    const isCsv = /\.csv$/i.test(staged.originalName);
    const sheet = typeof body.sheet === 'string' ? body.sheet.trim() : '';
    if (!isCsv && !sheet) {
      setFlash(req, 'error', 'Choisis la feuille à importer.');
      res.redirect(`/clients/import/${token}`);
      return;
    }

    const replace = body.mode === 'replace';
    if (replace && body.confirm_replace !== 'on') {
      setFlash(
        req,
        'error',
        'Pour remplacer la base, coche la case de confirmation de suppression.',
      );
      res.redirect(`/clients/import/${token}`);
      return;
    }

    try {
      const result = await parseClientFile(
        staged.buffer,
        staged.originalName,
        isCsv ? undefined : sheet,
      );

      if (replace && result.clients.length === 0) {
        setFlash(
          req,
          'warning',
          'Aucun client détecté : la base n’a pas été remplacée. Vérifie la feuille choisie.',
        );
        res.redirect(`/clients/import/${token}`);
        return;
      }

      const label = isCsv
        ? staged.originalName
        : `${staged.originalName} · ${sheet}`;
      const summary = applyImport(req, label, result, replace);
      ctx.staging.delete(token);
      flashImport(req, label, summary);
      res.redirect(summary.clients > 0 ? '/clients' : '/clients/import');
    } catch (error) {
      logger.warn('Import de la feuille refusé', error);
      setFlash(req, 'error', `Import impossible : ${errorMessage(error)}`);
      res.redirect(`/clients/import/${token}`);
    }
  });

  router.post('/clients/import/:token/cancel', (req: Request, res: Response) => {
    ctx.staging.delete(typeof req.params.token === 'string' ? req.params.token : '');
    setFlash(req, 'info', 'Import abandonné.');
    res.redirect('/clients/import');
  });

  router.get('/clients/export.xlsx', async (_req: Request, res: Response) => {
    const clients = ctx.clients.list();
    const contacts = ctx.contacts.listAll();
    const buffer = await buildClientsWorkbook(clients, contacts);
    const stamp = new Date().toISOString().slice(0, 10);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="greenflore-clients-${stamp}.xlsx"`,
    );
    res.send(buffer);
  });

  router.post('/clients/merge', (req: Request, res: Response) => {
    const ids = parseIds((req.body as Record<string, unknown>)?.client_ids);
    const keeperId = parseId((req.body as Record<string, unknown>)?.keeper_id);

    if (ids.length < 2) {
      setFlash(req, 'error', 'Coche au moins 2 clients à fusionner.');
      res.redirect('/clients');
      return;
    }
    if (!keeperId || !ids.includes(keeperId)) {
      setFlash(req, 'error', 'Choisis le client à conserver parmi la sélection.');
      res.redirect('/clients');
      return;
    }

    const result = ctx.merge.mergeMany(
      keeperId,
      ids.filter((id) => id !== keeperId),
    );
    if (!result) {
      setFlash(req, 'error', 'La fusion n’a pas pu être effectuée.');
      res.redirect('/clients');
      return;
    }

    ctx.audit.log(
      actor(req),
      'client.merge',
      `clients #${ids.join(', #')} → #${keeperId} · ` +
        `${result.movedContacts} contacts · ${result.movedInterventions} interventions`,
    );
    setFlash(
      req,
      'success',
      `${result.mergedNames.length + 1} clients fusionnés dans « ${result.keeper.name} » : ` +
        `${result.movedContacts} contact(s) et ${result.movedInterventions} intervention(s) déplacés.`,
    );
    res.redirect(`/clients/${keeperId}`);
  });

  router.post('/clients/delete-selection', (req: Request, res: Response) => {
    const ids = parseIds((req.body as Record<string, unknown>)?.client_ids);
    if (ids.length === 0) {
      setFlash(req, 'error', 'Coche au moins un client à supprimer.');
      res.redirect('/clients');
      return;
    }

    const count = ctx.clients.deleteMany(ids);
    ctx.audit.log(actor(req), 'client.delete-selection', `${count} clients`);
    setFlash(
      req,
      'success',
      `${count} client(s) supprimés, avec leurs contacts et interventions.`,
    );
    res.redirect('/clients');
  });

  router.get('/clients/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    res.render('clients/show', {
      title: client.name,
      active: 'clients',
      client,
      contacts: ctx.contacts.listByClient(client.id),
      interventions: ctx.interventions.byClient(client.id),
      mergeCandidates: ctx.clients.list().filter((candidate) => candidate.id !== client.id),
    });
  });

  router.get('/clients/:id/edit', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    renderForm(res, {
      mode: 'edit',
      client,
      contacts: ctx.contacts.listByClient(client.id),
      values: clientFormValues(client),
    });
  });

  router.post('/clients/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    const parsed = parseClientBody(req.body as Record<string, unknown>);
    if (!parsed.input) {
      renderForm(res, {
        mode: 'edit',
        client,
        contacts: ctx.contacts.listByClient(client.id),
        values: parsed.values,
        errors: parsed.errors,
        status: 422,
      });
      return;
    }

    const updated = ctx.clients.update(client.id, parsed.input);
    if (!updated) {
      notFound(res);
      return;
    }

    ctx.audit.log(actor(req), 'client.update', `client #${updated.id} · ${updated.name}`);
    setFlash(req, 'success', `Client « ${updated.name} » mis à jour.`);
    res.redirect(`/clients/${updated.id}`);
  });

  router.post('/clients/:id/contacts', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    const parsed = parseContactForm(req.body as Record<string, unknown>);
    if (!parsed.input) {
      setFlash(
        req,
        'error',
        Object.values(parsed.errors)[0] ?? 'Contact invalide.',
      );
      res.redirect(`/clients/${client.id}#contacts`);
      return;
    }

    const contact = ctx.contacts.create(client.id, parsed.input);
    ctx.audit.log(
      actor(req),
      'client.contact.create',
      `client #${client.id} · contact #${contact.id} · ${contact.name}`,
    );
    setFlash(req, 'success', `Contact « ${contact.name} » ajouté.`);
    res.redirect(`/clients/${client.id}#contacts`);
  });

  router.post('/clients/:id/contacts/:contactId/primary', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    const contactId = parseId(req.params.contactId);
    const updated = contactId
      ? ctx.contactService.promoteToPrimary(client.id, contactId)
      : null;
    if (!updated) {
      notFound(res);
      return;
    }

    ctx.audit.log(
      actor(req),
      'client.contact.promote',
      `client #${client.id} · contact #${contactId}`,
    );
    setFlash(req, 'success', 'Contact principal mis à jour.');
    const returnTo = (req.body as Record<string, unknown>)?.return_to;
    res.redirect(
      returnTo === 'edit'
        ? `/clients/${client.id}/edit#contacts`
        : `/clients/${client.id}#contacts`,
    );
  });

  router.post('/clients/:id/contacts/:contactId/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    const contactId = parseId(req.params.contactId);
    const contact = contactId ? ctx.contacts.get(contactId) : null;
    if (!contact || contact.client_id !== client.id) {
      notFound(res);
      return;
    }

    ctx.contacts.delete(contact.id);
    ctx.audit.log(
      actor(req),
      'client.contact.delete',
      `client #${client.id} · contact #${contact.id} · ${contact.name}`,
    );
    setFlash(req, 'success', `Contact « ${contact.name} » supprimé.`);
    const returnTo = (req.body as Record<string, unknown>)?.return_to;
    res.redirect(
      returnTo === 'edit'
        ? `/clients/${client.id}/edit#contacts`
        : `/clients/${client.id}#contacts`,
    );
  });

  router.post('/clients/:id/merge', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const keeper = id ? ctx.clients.get(id) : null;
    if (!keeper) {
      notFound(res);
      return;
    }

    const duplicateId = parseId(req.body?.duplicate_id);
    if (!duplicateId || duplicateId === keeper.id) {
      setFlash(req, 'error', 'Choisis un client différent à fusionner.');
      res.redirect(`/clients/${keeper.id}`);
      return;
    }

    const duplicate = ctx.clients.get(duplicateId);
    if (!duplicate) {
      setFlash(req, 'error', 'Le client à fusionner est introuvable.');
      res.redirect(`/clients/${keeper.id}`);
      return;
    }

    const result = ctx.merge.merge(keeper.id, duplicateId);
    if (!result) {
      setFlash(req, 'error', 'La fusion n’a pas pu être effectuée.');
      res.redirect(`/clients/${keeper.id}`);
      return;
    }

    ctx.audit.log(
      actor(req),
      'client.merge',
      `client #${keeper.id} ← #${duplicateId} · ${duplicate.name} · ` +
        `${result.movedContacts} contacts · ${result.movedInterventions} interventions`,
    );
    setFlash(
      req,
      'success',
      `« ${result.duplicateName} » fusionné dans cette fiche : ` +
        `${result.movedContacts} contact(s) et ${result.movedInterventions} intervention(s) déplacés.`,
    );
    res.redirect(`/clients/${keeper.id}`);
  });

  router.post('/clients/:id/delete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    const client = id ? ctx.clients.get(id) : null;
    if (!client) {
      notFound(res);
      return;
    }

    ctx.clients.delete(client.id);
    ctx.audit.log(actor(req), 'client.delete', `client #${client.id} · ${client.name}`);
    setFlash(req, 'success', `Client « ${client.name} » supprimé.`);
    res.redirect('/clients');
  });

  return router;
}
