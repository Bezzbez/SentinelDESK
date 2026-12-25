import { createDatabase } from '@sentineldesk/database';
import { ZodError } from 'zod';
import { loadConfig } from '../core/config';
import { createPlatformAdmin } from './admin';

async function main([name, email, ...rest]: string[]) {
  if (!name || !email || rest.length)
    throw new Error('Use: pnpm admin:create "Full Name" email@example.com');
  const config = loadConfig();
  // The API's own database user is not allowed to create platform admins.
  const owner = process.env.DATABASE_OWNER_URL;
  if (!owner) throw new Error('Set DATABASE_OWNER_URL to create a platform admin.');
  const db = createDatabase(owner, { secretKey: config.SECRET_KEY });
  try {
    const { created, link } = await createPlatformAdmin(db, config.WEB_ORIGIN, { name, email });
    console.log(created ? 'Platform admin created.' : 'This platform admin already exists.');
    console.log(`Choose a password here. The link works once, for 10 minutes:\n\n  ${link}\n`);
  } finally {
    await db.close();
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  if (error instanceof ZodError) error.issues.forEach((issue) => console.error(issue.message));
  else console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
