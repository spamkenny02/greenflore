/* Petit logger lisible, sans dépendance externe. */

type Level = 'debug' | 'info' | 'warn' | 'error';

const LABELS: Record<Level, string> = {
  debug: 'DEBUG',
  info: 'INFO ',
  warn: 'WARN ',
  error: 'ERROR',
};

function write(level: Level, message: string, meta?: unknown): void {
  const line = `[${new Date().toISOString()}] ${LABELS[level]} ${message}`;
  if (meta === undefined) {
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
    return;
  }

  if (level === 'error') console.error(line, meta);
  else if (level === 'warn') console.warn(line, meta);
  else console.log(line, meta);
}

export const logger = {
  debug: (message: string, meta?: unknown) => {
    if (process.env.LOG_LEVEL === 'debug') write('debug', message, meta);
  },
  info: (message: string, meta?: unknown) => write('info', message, meta),
  warn: (message: string, meta?: unknown) => write('warn', message, meta),
  error: (message: string, meta?: unknown) => write('error', message, meta),
};
