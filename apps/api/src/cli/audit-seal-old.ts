import { createDatabase, sealKey } from '@sentineldesk/database';
import { loadConfig } from '../core/config';
import { sealOldEvents } from './audit-trail';

async function main() {
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
  try {
    const { already, sealed } = await sealOldEvents(db, sealKey(config.SECRET_KEY));
    console.log(
      already
        ? 'This was already done, and works only once. Run "pnpm audit:verify" to check the trail.'
        : `Sealed ${sealed} older ${sealed === 1 ? 'event' : 'events'}. This never has to run again.`,
    );
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  // Messages of the database can hold values, so only the kind of error is shown.
  const known = error instanceof Error && error.message.startsWith('Check these settings');
  console.error(known ? error.message : `Could not finish (${nameOf(error)}). Run it again.`);
  process.exitCode = 1;
});
const nameOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
