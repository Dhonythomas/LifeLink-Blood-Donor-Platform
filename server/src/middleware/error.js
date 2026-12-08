import { AppError } from '../lib/errors.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl.split('?')[0]}` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { message: err.message, fieldErrors: err.fieldErrors } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'The request body is not valid JSON.' } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'The request body is too large.' } });
  }
  // Prisma known errors
  if (err?.code === 'P2002') {
    return res.status(409).json({ error: { message: 'A record with these details already exists.' } });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({ error: { message: 'The requested record was not found.' } });
  }

  console.error('[error]', err);
  res.status(500).json({
    error: { message: 'Something went wrong on our side. Please try again.', ...(env.isProd ? {} : { debug: String(err?.stack || err) }) },
  });
}
