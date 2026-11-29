import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  logger.error(err.message, {
    path: req.path,
    method: req.method,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { message: err.message, code: err.code },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: { message: err.issues[0]?.message ?? 'Invalid input', code: 'VALIDATION_ERROR' },
    });
  }

  if (err.message === 'Insufficient permissions' || err.message === 'Organization context required') {
    return res.status(403).json({
      success: false,
      error: { message: 'Forbidden', code: 'FORBIDDEN' },
    });
  }

  if ((err as any).code === '23505') {
    return res.status(409).json({
      success: false,
      error: { message: 'Record already exists', code: 'CONFLICT' },
    });
  }
  if ((err as any).code === '23503') {
    return res.status(400).json({
      success: false,
      error: { message: 'Referenced record not found', code: 'FOREIGN_KEY_VIOLATION' },
    });
  }
  // Malformed ids / dates / enum values from the client are input errors, not server faults.
  if ((err as any).code === '22P02' && /type uuid/.test(err.message)) {
    return res.status(404).json({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
  }
  if (['22P02', '22007', '22008', '23514', '23502'].includes((err as any).code)) {
    return res.status(400).json({ success: false, error: { message: 'Invalid input', code: 'VALIDATION_ERROR' } });
  }
  if ((err as any).code === 'P0001') {
    return res.status(409).json({
      success: false,
      error: { message: err.message, code: 'SEAT_CONFLICT' },
    });
  }

  return res.status(500).json({
    success: false,
    error: {
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
      code: 'INTERNAL_ERROR',
    },
  });
}
