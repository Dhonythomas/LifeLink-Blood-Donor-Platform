// Applies the SQL migrations in prisma/migrations directly to the SQLite file using
// better-sqlite3 and records them in Prisma's _prisma_migrations table (so Prisma
// recognises them). Use it as an alternative to "prisma migrate deploy" when the Prisma
// CLI cannot download its engine (restricted / offline networks).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { SERVER_ROOT, databaseFilePath } from '../src/config/dbUrl.js';
import 'dotenv/config';

const dbPath = databaseFilePath(process.env.DATABASE_URL);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "checksum" TEXT NOT NULL,
  "finished_at" DATETIME,
  "migration_name" TEXT NOT NULL,
  "logs" TEXT,
  "rolled_back_at" DATETIME,
  "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
  "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
)`);

const migrationsDir = path.join(SERVER_ROOT, 'prisma', 'migrations');
const folders = fs
  .readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const applied = new Set(db.prepare('SELECT migration_name FROM _prisma_migrations').all().map((r) => r.migration_name));
let count = 0;
for (const name of folders) {
  if (applied.has(name)) continue;
  const sql = fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8');
  db.transaction(() => {
    db.exec(sql);
    db.prepare(
      `INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count)
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, 1)`,
    ).run(crypto.randomUUID(), crypto.createHash('sha256').update(sql).digest('hex'), name);
  })();
  console.log(`✔ Applied migration ${name}`);
  count++;
}
if (count === 0) console.log('✔ Database is already up to date.');
db.close();
