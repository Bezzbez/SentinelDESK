// Starts one part of the app for the browser tests, on a fresh database.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
const pg = createRequire(new URL('../apps/api/package.json', import.meta.url))('pg');
const name = process.env.E2E_DATABASE;
const on = (url, database) => Object.assign(new URL(url), { pathname: `/${database}` }).toString();
const owner = process.env.DATABASE_OWNER_URL;
const env = {
  ...process.env,
  DATABASE_OWNER_URL: on(owner, name),
  DATABASE_URL: on(process.env.DATABASE_URL, name),
};
const run = (args) => execFileSync('pnpm', args, { env, stdio: 'inherit', shell: true });
const start = (cwd, args) => {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill());
  child.on('exit', (code) => process.exit(code ?? 0));
};

if (process.argv[2] === 'api') {
  const admin = new pg.Client({ connectionString: on(owner, 'postgres') });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  run(['db:migrate']);
  start('apps/api', ['--import', 'tsx', 'src/server.ts']);
} else {
  env.NODE_ENV = 'production';
  run(['--filter', '@sentineldesk/web', 'build']);
  start('apps/web', ['server.mjs']);
}
