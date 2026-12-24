// Creates .env from .env.example with random secrets. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists. Nothing changed.');
  process.exit(0);
}
const owner = randomBytes(24).toString('hex');
const app = randomBytes(24).toString('hex');
const text = readFileSync('.env.example', 'utf8')
  .replace('DB_OWNER_PASSWORD=change-me', `DB_OWNER_PASSWORD=${owner}`)
  .replace('DB_APP_PASSWORD=change-me', `DB_APP_PASSWORD=${app}`)
  .replace('sentinel_owner:change-me', `sentinel_owner:${owner}`)
  .replace('sentinel_app:change-me', `sentinel_app:${app}`)
  .replace('SECRET_KEY=change-me', `SECRET_KEY=${randomBytes(32).toString('base64')}`);
writeFileSync('.env', text, { mode: 0o600 });
console.log('Created .env with random secrets.');
