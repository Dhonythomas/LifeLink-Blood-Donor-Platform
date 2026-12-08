import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { expireOverdueRequests } from './services/requests.js';

const app = createApp();

async function main() {
  await prisma.$connect();
  // WAL gives SQLite much better read/write concurrency; failure here is non-fatal.
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL').catch(() => {});

  const server = app.listen(env.port, () => {
    console.log(`\n🩸 LifeLink API running on http://localhost:${env.port}  (${env.nodeEnv})`);
    console.log(`   Health check: http://localhost:${env.port}/api/health\n`);
  });

  // Expire overdue requests every 15 minutes.
  const timer = setInterval(() => expireOverdueRequests().catch((e) => console.error('[expire]', e.message)), 15 * 60 * 1000);
  timer.unref();

  const shutdown = async (signal) => {
    console.log(`\n${signal} received – shutting down…`);
    clearInterval(timer);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Failed to start LifeLink API:', err.message);
  if (/no such table/i.test(err.message) || /unable to open/i.test(err.message)) {
    console.error('Did you run "npm run setup" (or "npm run db:migrate && npm run db:seed")?');
  }
  process.exit(1);
});
