// Deletes the SQLite database, re-creates the tables and loads the demo data.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { databaseFilePath } from '../src/config/dbUrl.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = databaseFilePath(process.env.DATABASE_URL);
for (const suffix of ['', '-wal', '-shm', '-journal']) {
  if (fs.existsSync(file + suffix)) fs.rmSync(file + suffix);
}
console.log('🗑  Removed existing database.');
execFileSync(process.execPath, [path.join(here, 'db-init.js')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(here, '..', 'prisma', 'seed.js')], { stdio: 'inherit' });
