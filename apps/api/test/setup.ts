import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const on = (url: string, database: string) => {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
};

/** A new, empty database with the real migrations and the real limited user. */
export async function createTestDatabase(name: string) {
  const owner = process.env.DATABASE_OWNER_URL!;
  const admin = new pg.Client({ connectionString: on(owner, 'postgres') });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const urls = {
    DATABASE_OWNER_URL: on(owner, name),
    DATABASE_URL: on(process.env.DATABASE_URL!, name),
  };
  execFileSync('pnpm', ['--filter', '@sentineldesk/database', 'migrate'], {
    env: { ...process.env, ...urls },
    shell: true,
    stdio: 'pipe',
  });
  return urls;
}

/**
 * Builds a fresh database for this run.
 * TEST_DB lets two runs happen at once: TEST_DB=orgs pnpm test
 */
export default async function setup() {
  const env = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (!process.env.DATABASE_URL && existsSync(env)) process.loadEnvFile(env);
  const name = `sentineldesk_test_${(process.env.TEST_DB ?? 'main').replace(/[^a-z0-9_]/g, '')}`;
  Object.assign(process.env, await createTestDatabase(name));
}
