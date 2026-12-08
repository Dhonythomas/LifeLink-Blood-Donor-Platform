// Prisma 7 configuration: schema location, migrations folder and the database URL.
// Prisma 7 no longer reads .env on its own, so we load it here.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { resolveDatabaseUrl } from './src/config/dbUrl.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.js',
  },
  datasource: {
    url: resolveDatabaseUrl(),
  },
});
