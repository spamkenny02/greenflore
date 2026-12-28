import { Router, type Request, type Response } from 'express';
import type { AppContext } from '../../context.js';

const ACTION_LABELS: Record<string, string> = {
  'client.create': 'Client créé',
  'client.update': 'Client modifié',
  'client.delete': 'Client supprimé',
  'client.delete-selection': 'Sélection de clients supprimée',
  'client.merge': 'Clients fusionnés',
  'client.import': 'Import du fichier client',
  'client.contact.create': 'Contact ajouté',
  'client.contact.promote': 'Contact principal changé',
  'client.contact.delete': 'Contact supprimé',
  'admin.sheet.update': 'Fiche d’intervention modifiée',
  'admin.sheet.reset': 'Fiche d’intervention réinitialisée',
  'admin.employee.create': 'Salarié ajouté',
  'admin.employee.update': 'Salarié modifié',
  'admin.employee.delete': 'Salarié supprimé',
  'intervention.create': 'Intervention planifiée',
  'intervention.update': 'Intervention modifiée',
  'intervention.status': 'Statut d’intervention changé',
  'intervention.move': 'Intervention déplacée',
  'intervention.resize': 'Durée d’intervention modifiée',
  'intervention.delete': 'Intervention supprimée',
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function actionTone(action: string): 'lime' | 'red' | 'neutral' | 'orange' {
  if (action === 'client.import') return 'orange';
  if (action === 'client.delete-selection') return 'red';
  if (action.endsWith('.create')) return 'lime';
  if (action.endsWith('.delete')) return 'red';
  if (action.startsWith('intervention.')) return 'orange';
  return 'neutral';
}

export function dashboardRouter(ctx: AppContext): Router {
  const router = Router();

  router.get('/', (_req: Request, res: Response) => {
    const counts = ctx.interventions.counts();

    res.render('dashboard', {
      title: "Vue d'ensemble",
      active: 'dashboard',
      stats: {
        clients: ctx.clients.count(),
        ...counts,
      },
      upcoming: ctx.interventions.upcoming(6),
      recentClients: ctx.clients.recent(5),
      activity: ctx.audit.recent(7).map((entry) => ({
        ...entry,
        label: actionLabel(entry.action),
        tone: actionTone(entry.action),
      })),
    });
  });

  return router;
}
