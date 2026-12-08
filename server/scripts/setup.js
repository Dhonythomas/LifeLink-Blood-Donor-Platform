// One-command setup: .env -> Prisma Client -> database tables -> sample data.
//
// "prisma migrate deploy" is used first. Prisma downloads a small engine binary for it, which
// can fail on restricted or offline networks. In that case the same SQL migrations are applied
// directly with better-sqlite3 (scripts/db-init.js), so setup still finishes.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`\n✖ LifeLink needs Node.js 22.12 or newer (you have ${process.versions.node}).\n  Install the current LTS from https://nodejs.org and run "npm run setup" again.`);
  process.exit(1);
}

const { default: Database } = await import('better-sqlite3');
const { SERVER_ROOT, databaseFilePath } = await import('../src/config/dbUrl.js');

const run = (label, command) => {
  console.log(`\n▶ ${label}`);
  return spawnSync(command, { stdio: 'inherit', shell: true, cwd: SERVER_ROOT }).status === 0;
};
const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};

if (!run('Creating server/.env (if missing)', 'node scripts/init-env.js')) fail('Could not create the .env file.');
const { default: dotenv } = await import('dotenv');
dotenv.config({ path: `${SERVER_ROOT}/.env` });

if (!run('Generating the Prisma Client', 'npx prisma generate')) {
  fail('"prisma generate" failed. Check your internet connection (Prisma downloads small files on first use) and run "npm run setup" again.');
}

const hasTables = () => {
  const file = databaseFilePath(process.env.DATABASE_URL);
  if (!fs.existsSync(file)) return false;
  const db = new Database(file, { readonly: true });
  try {
    return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'User'").get());
  } finally {
    db.close();
  }
};

const migrated = run('Creating the database tables (prisma migrate deploy)', 'npx prisma migrate deploy');
if (!migrated || !hasTables()) {
  console.warn('\n⚠ Prisma could not apply the migrations (often a blocked download). Applying the same SQL migrations directly instead.');
  if (!run('Creating the database tables (direct)', 'node scripts/db-init.js') || !hasTables()) fail('Could not create the database tables.');
}

if (!run('Adding sample data', 'node prisma/seed.js')) fail('Seeding failed.');
console.log('\n✅ Setup complete. Start the app from the project root with:  npm run dev');
