/** An answer the caller may see. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const invalid = (message: string, fields?: Record<string, string>, code = 'INVALID') =>
  new AppError(400, code, message, fields);
export const signedOut = () => new AppError(401, 'SIGNED_OUT', 'Sign in to continue.');
export const notAllowed = (message = "Your role doesn't allow this.") =>
  new AppError(403, 'NOT_ALLOWED', message);
export const notFound = () => new AppError(404, 'NOT_FOUND', "We couldn't find that.");
export const conflict = (code: string, message: string) => new AppError(409, code, message);
export const stale = () =>
  conflict('CHANGED_MEANWHILE', 'Someone changed this meanwhile. Reload and try again.');
export const tooMany = (message = 'Too many attempts. Wait a while and try again.') =>
  new AppError(429, 'TOO_MANY', message);
