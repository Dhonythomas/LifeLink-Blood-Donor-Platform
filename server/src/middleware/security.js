import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

const limitMessage = { error: { message: 'Too many requests. Please slow down and try again shortly.' } };

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.rateLimitMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.authRateLimitMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message: 'Too many sign-in attempts. Please wait a few minutes and try again.' } },
});

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): browsers always send an
 * Origin header on cross-site state-changing requests, so reject any whose origin
 * is neither a configured client origin nor this server itself.
 */
export function originGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser clients (curl, tests) – cookies are not auto-attached there
  const selfOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin === selfOrigin || env.clientOrigins.includes(origin)) return next();
  next(new AppError(403, 'Request blocked: untrusted origin.'));
}
