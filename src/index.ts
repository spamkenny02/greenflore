import { config, publicUrl } from './config.js';
import { createContext } from './context.js';
import { logger } from './logger.js';
import { hashPassword } from './util/passwords.js';
import { startWebServer } from './web/server.js';

async function main(): Promise<void> {
  logger.info(`Démarrage de ${config.appName} · environnement ${config.env}`);
  logger.info(`Configuration externe : ${config.configPath}`);
  logger.info(`Base de données : ${config.databasePath}`);

  const ctx = createContext(config);

  // Premier démarrage : le compte admin vient de la configuration.
  // Ensuite, les comptes se gèrent depuis Administration.
  if (ctx.users.count() === 0) {
    const passwordHash =
      config.adminPasswordHash ??
      (config.adminPassword ? hashPassword(config.adminPassword) : null);
    if (!passwordHash) {
      throw new Error(
        'Aucun utilisateur en base et aucun mot de passe administrateur configuré (auth.password ou auth.passwordHash).',
      );
    }
    ctx.users.ensureAdmin(config.adminUsername, passwordHash);
    logger.info(`Compte administrateur initial créé : ${config.adminUsername}`);
  }

  const orphans = ctx.photoStorage.cleanup(ctx.photos.listAll().map((photo) => photo.filename));
  if (orphans > 0) logger.info(`${orphans} photo(s) orpheline(s) nettoyée(s).`);
  const server = await startWebServer(ctx);

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info(`Signal ${signal} reçu, arrêt en cours…`);

    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      setTimeout(resolve, 5000).unref();
    });
    ctx.close();
    logger.info('Arrêt terminé.');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Promesse rejetée non gérée', reason);
  });
  process.on('uncaughtException', (error) => {
    logger.error('Exception non interceptée', error);
  });

  logger.info(`Application prête : ${publicUrl('/')}`);
}

main().catch((error) => {
  logger.error('Impossible de démarrer l’application', error);
  process.exit(1);
});
