import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

const env = new URL('../../.env', import.meta.url);
if (!process.env.DATABASE_OWNER_URL && existsSync(env)) process.loadEnvFile(env);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Only migrations use this address. The API connects as a limited user.
  datasource: { url: process.env.DATABASE_OWNER_URL ?? '' },
});
