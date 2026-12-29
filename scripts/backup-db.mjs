#!/usr/bin/env node
/**
 * Produit une copie SQLite cohérente (WAL consolidé) de la base active,
 * puis la remplace atomiquement. À lancer APPLICATION ARRÊTÉE avant de
 * committer data/5customs-field.sqlite dans Git.
 *
 *   docker compose stop field
 *   npm run backup-db
 *   git add data/5customs-field.sqlite && git commit -m "..." && git push
 */
import { chmodSync, chownSync, existsSync, rmSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = resolve(process.env.DATABASE_PATH ?? './data/5customs-field.sqlite');
if (!existsSync(dbPath)) {
  console.error(`Base introuvable : ${dbPath}`);
  process.exit(1);
}

const before = statSync(dbPath);
const tmpPath = join(dirname(dbPath), '.5customs-field.sqlite.backup-tmp');
rmSync(tmpPath, { force: true });
const escaped = tmpPath.replaceAll("'", "''");

const db = new DatabaseSync(dbPath);
try {
  // Intègre le WAL dans le fichier principal avant la copie.
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  db.exec(`VACUUM INTO '${escaped}'`);
} finally {
  db.close();
}

const snapshot = new DatabaseSync(tmpPath);
try {
  const check = snapshot.prepare('PRAGMA integrity_check').get();
  if (!check || check.integrity_check !== 'ok') {
    throw new Error(`Intégrité du snapshot invalide : ${JSON.stringify(check)}`);
  }
  const version = snapshot.prepare('PRAGMA user_version').get();
  console.log(`Snapshot cohérent · user_version=${version?.user_version}`);
} finally {
  snapshot.close();
}

renameSync(tmpPath, dbPath);
// Le conteneur Docker tourne avec l'utilisateur node (UID/GID 1000) :
// préserver ou restaurer la propriété afin que la base reste accessible en écriture.
try {
  if (process.getuid?.() === 0) {
    chownSync(dbPath, before.uid === 0 ? 1000 : before.uid, before.gid === 0 ? 1000 : before.gid);
  } else {
    chownSync(dbPath, before.uid, before.gid);
  }
} catch {
  // Propriétaire non modifiable (ex. système de fichiers sans chown) : on continue.
}
chmodSync(dbPath, 0o644);
for (const suffix of ['-wal', '-shm']) {
  rmSync(`${dbPath}${suffix}`, { force: true });
}

console.log(`Base prête pour Git : ${dbPath}`);
