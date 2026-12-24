import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/**
 * Builds a fresh database for this run, using the real migrations and the real limited user.
 * TEST_DB lets two runs happen at once: TEST_DB=orgs pnpm test
 */
export default async function setup() {
  const env = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (!process.env.DATABASE_URL && existsSync(env)) process.loadEnvFile(env);
  const name = `sentineldesk_test_${(process.env.TEST_DB ?? 'main').replace(/[^a-z0-9_]/g, '')}`;
  const on = (url: string, database: string) => {
    const u = new URL(url);
    u.pathname = `/${database}`;
    return u.toString();
  };
  const owner = process.env.DATABASE_OWNER_URL!;
  const admin = new pg.Client({ connectionString: on(owner, 'postgres') });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  process.env.DATABASE_OWNER_URL = on(owner, name);
  process.env.DATABASE_URL = on(process.env.DATABASE_URL!, name);
  execFileSync('pnpm', ['--filter', '@sentineldesk/database', 'migrate'], {
    env: process.env,
    shell: true,
    stdio: 'pipe',
  });
}
