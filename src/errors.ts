/** Erreur métier destinée à être affichée telle quelle à l'administrateur. */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly hint?: string;

  constructor(message: string, options: { statusCode?: number; code?: string; hint?: string } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = options.statusCode ?? 400;
    this.code = options.code ?? 'APP_ERROR';
    this.hint = options.hint;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function errorMessage(error: unknown): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}
