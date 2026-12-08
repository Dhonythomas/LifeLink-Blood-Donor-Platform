import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { conflict, forbidden, unauthorized } from '../lib/errors.js';

export const COOKIE_NAME = 'll_token';

const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
function expiresInMs(value) {
  const match = /^(\d+)\s*([smhd])$/.exec(String(value).trim());
  return match ? Number(match[1]) * UNIT_MS[match[2]] : 7 * UNIT_MS.d;
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

// The token lives in an httpOnly cookie, so JavaScript in the browser (and therefore
// any XSS payload) can never read it.
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.isProd,
  path: '/',
});

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: expiresInMs(env.jwtExpiresIn) });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

/** Requires a valid session. Loads the user (and donor profile) fresh from the database. */
export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  const token = req.cookies?.[COOKIE_NAME] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw unauthorized('Your session has expired. Please sign in again.');
  }

  const user = await prisma.user.findUnique({
    where: { id: String(payload.sub) },
    include: { donorProfile: true },
  });
  if (!user) throw unauthorized();
  if (user.status !== 'ACTIVE') throw forbidden('Your account has been suspended. Please contact support.');

  req.user = user;
  next();
}

/** Role-based access control – use after authenticate. */
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role) ? next() : next(forbidden('Your account type cannot access this resource'));

/** Donor routes need a donor profile to exist. */
export function requireDonorProfile(req, res, next) {
  if (!req.user.donorProfile) return next(conflict('Please complete your donor profile first'));
  req.donor = req.user.donorProfile;
  next();
}
