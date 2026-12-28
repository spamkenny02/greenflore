import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface StagedImport {
  token: string;
  originalName: string;
}

interface StagedMeta {
  originalName: string;
  createdAt: number;
}

const TOKEN_PATTERN = /^[a-f0-9]{32}$/;

/**
 * Stocke temporairement un fichier importé le temps que l'utilisateur
 * choisisse la feuille XLSX à traiter.
 */
export class ImportStaging {
  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true });
  }

  save(buffer: Buffer, originalName: string): StagedImport {
    this.cleanup();
    const token = randomBytes(16).toString('hex');
    const meta: StagedMeta = { originalName, createdAt: Date.now() };
    writeFileSync(join(this.directory, `${token}.upload`), buffer);
    writeFileSync(join(this.directory, `${token}.json`), JSON.stringify(meta));
    return { token, originalName };
  }

  load(token: string): { buffer: Buffer; originalName: string } | null {
    if (!TOKEN_PATTERN.test(token)) return null;
    try {
      const meta = JSON.parse(
        readFileSync(join(this.directory, `${token}.json`), 'utf8'),
      ) as StagedMeta;
      const buffer = readFileSync(join(this.directory, `${token}.upload`));
      return { buffer, originalName: meta.originalName || 'import.xlsx' };
    } catch {
      return null;
    }
  }

  delete(token: string): void {
    if (!TOKEN_PATTERN.test(token)) return;
    rmSync(join(this.directory, `${token}.upload`), { force: true });
    rmSync(join(this.directory, `${token}.json`), { force: true });
  }

  /** Supprime les imports abandonnés (une heure par défaut). */
  cleanup(maxAgeMs = 3_600_000): void {
    let entries: string[];
    try {
      entries = readdirSync(this.directory);
    } catch {
      return;
    }

    const now = Date.now();
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      const path = join(this.directory, entry);
      try {
        if (now - statSync(path).mtimeMs > maxAgeMs) {
          this.delete(entry.slice(0, -'.json'.length));
        }
      } catch {
        // Fichier disparu entre-temps : rien à faire.
      }
    }
  }
}
