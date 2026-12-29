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
import { existsSync, rmSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = resolve(process.env.DATABASE_PATH ?? './data/5customs-field.sqlite');
if (!existsSync(dbPath)) {
  console.error(`Base introuvable : ${dbPath}`);
  process.exit(1);
}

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
for (const suffix of ['-wal', '-shm']) {
  rmSync(`${dbPath}${suffix}`, { force: true });
}

console.log(`Base prête pour Git : ${dbPath}`);
