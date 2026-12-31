import type { NextFunction, Request, Response, RequestHandler } from 'express';
import { BoothError } from './errors';
import { logger } from './logger';

/** Wraps an async route so rejected promises reach the error middleware. */
export function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

export function requireString(body: unknown, field: string, maxLength = 2000): string {
  const value = (body as Record<string, unknown> | null)?.[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BoothError('missing_field', `Missing required field: ${field}.`, 400);
  }
  if (value.length > maxLength) {
    throw new BoothError('field_too_long', `The ${field} value is too long.`, 400);
  }
  return value.trim();
}

export function optionalString(body: unknown, field: string): string | undefined {
  const value = (body as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export function errorMiddleware(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (error instanceof BoothError) {
    logger.warn('api', `${req.method} ${req.path} -> ${error.code}: ${error.message}`, error.detail);
    res.status(error.status).json({ ok: false, code: error.code, message: error.message });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ ok: false, code: 'invalid_json', message: 'The request body was not valid JSON.' });
    return;
  }

  if ((error as { type?: string })?.type === 'entity.too.large') {
    res.status(413).json({
      ok: false,
      code: 'payload_too_large',
      message: 'The photo was too large for the booth service.'
    });
    return;
  }

  logger.error('api', `Unhandled error on ${req.method} ${req.path}`, error);
  res.status(500).json({
    ok: false,
    code: 'internal_error',
    message: 'The booth service hit an unexpected problem. Please try again.'
  });
}
