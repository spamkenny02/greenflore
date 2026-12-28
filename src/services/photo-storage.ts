import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const FILENAME_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

/** Stocke les photos sur le disque, hors image Docker (dossier data). */
export class PhotoStorage {
  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true });
  }

  save(buffer: Buffer, mime: string): string {
    const extension = ALLOWED_IMAGE_TYPES[mime];
    if (!extension) throw new Error('Format d’image non pris en charge.');

    const filename = `${randomBytes(16).toString('hex')}${extension}`;
    writeFileSync(join(this.directory, filename), buffer);
    return filename;
  }

  read(filename: string): Buffer | null {
    if (!FILENAME_PATTERN.test(filename)) return null;
    try {
      return readFileSync(join(this.directory, filename));
    } catch {
      return null;
    }
  }

  delete(filename: string): void {
    if (!FILENAME_PATTERN.test(filename)) return;
    rmSync(join(this.directory, filename), { force: true });
  }

  /** Supprime les fichiers qui ne sont plus référencés en base. */
  cleanup(knownFilenames: string[]): number {
    const known = new Set(knownFilenames);
    let removed = 0;

    let entries: string[];
    try {
      entries = readdirSync(this.directory);
    } catch {
      return 0;
    }

    for (const entry of entries) {
      if (known.has(entry)) continue;
      if (extname(entry) && FILENAME_PATTERN.test(entry)) {
        rmSync(join(this.directory, entry), { force: true });
        removed += 1;
      }
    }
    return removed;
  }
}
