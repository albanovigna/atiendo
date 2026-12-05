import { config } from 'dotenv';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

config({ path: resolve(process.cwd(), '.env'), quiet: true });
config({ path: resolve(process.cwd(), '../../.env'), quiet: true });

// Migrations need a direct session. Neon’s pooled DATABASE_URL goes through PgBouncer,
// which cannot run Prisma migrations, so DIRECT_URL wins when it is set.
const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://atiendo@localhost:5432/atiendo';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: databaseUrl,
  },
});
