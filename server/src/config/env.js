import 'dotenv/config';
import { resolveDatabaseUrl } from './dbUrl.js';

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';

const jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret || jwtSecret.startsWith('replace-me') || jwtSecret.length < 16) {
  console.error(
    '\n✖ JWT_SECRET is missing or too short.\n' +
      '  Run "npm run env:init" inside /server (or "npm run setup" in the project root)\n' +
      '  to create a .env file with a secure random secret.\n',
  );
  process.exit(1);
}

export const env = Object.freeze({
  nodeEnv,
  isProd: nodeEnv === 'production',
  port: int(process.env.PORT, 4000),
  databaseUrl: resolveDatabaseUrl(),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  bcryptRounds: Math.min(Math.max(int(process.env.BCRYPT_ROUNDS, 12), 4), 15),
  rateLimitMax: int(process.env.RATE_LIMIT_MAX, 600),
  authRateLimitMax: int(process.env.AUTH_RATE_LIMIT_MAX, 40),
  donationIntervalDays: int(process.env.DONATION_INTERVAL_DAYS, 90),
  serveClient: (process.env.SERVE_CLIENT || 'true') !== 'false',
});
