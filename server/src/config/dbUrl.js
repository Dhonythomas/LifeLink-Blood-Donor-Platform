import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the /server folder. */
export const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Turns DATABASE_URL (e.g. "file:./prisma/dev.db") into an absolute "file:" URL.
 * Relative paths are resolved from the /server folder so the Prisma CLI, the seed
 * script and the running API always talk to exactly the same SQLite file,
 * no matter which directory a command is started from.
 */
export function resolveDatabaseUrl(raw = process.env.DATABASE_URL) {
  const value = raw && raw.trim() ? raw.trim() : 'file:./prisma/dev.db';
  if (!value.startsWith('file:')) {
    throw new Error('DATABASE_URL must be a SQLite URL such as "file:./prisma/dev.db"');
  }
  const filePath = value.slice('file:'.length);
  const absolute = path.isAbsolute(filePath) ? filePath : path.resolve(SERVER_ROOT, filePath);
  return `file:${absolute.replace(/\\/g, '/')}`;
}

/** Plain filesystem path of the SQLite file. */
export function databaseFilePath(raw) {
  return resolveDatabaseUrl(raw).slice('file:'.length);
}
