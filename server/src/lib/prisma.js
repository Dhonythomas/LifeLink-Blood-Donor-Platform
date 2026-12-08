import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { resolveDatabaseUrl } from '../config/dbUrl.js';

// Prisma 7 talks to SQLite through a driver adapter (better-sqlite3), so no
// native Prisma query-engine binary is needed at runtime.
const adapter = new PrismaBetterSqlite3({ url: resolveDatabaseUrl() });

export const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error'],
});
