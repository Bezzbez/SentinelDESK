import { createDatabase } from '@sentineldesk/database';
import { isLocal, loadConfig } from '../core/config';
import { sampleOrganizations, seedOrganization } from './sample-data';

async function main() {
  const config = loadConfig();
  if (config.NODE_ENV === 'production' || !isLocal(config.WEB_ORIGIN))
    throw new Error('Sample data never goes into production.');
  const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
  try {
    for (const organization of sampleOrganizations) {
      const { created, workAdded, logins } = await seedOrganization(db, organization);
      console.log(
        created
          ? `Added ${organization.name}.`
          : workAdded
            ? `${organization.name} is already there. Added its projects, tasks and findings.`
            : `${organization.name} is already there. Nothing changed.`,
      );
      // Printed straight away: only the hash is stored, so this is the one chance to read them.
      for (const { email, password } of logins) console.log(`  ${email}  ${password}`);
      if (logins.length) console.log('  Write these down. They are not shown again.');
    }
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
