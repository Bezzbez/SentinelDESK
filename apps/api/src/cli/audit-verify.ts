import { createDatabase, sealKey } from '@sentineldesk/database';
import { loadConfig } from '../core/config';
import { type Report, verifyTrail } from './audit-trail';

/** Compare the numbers with those of an earlier run: they only ever grow. */
function describe({ chain, checked, later, problem }: Report) {
  const name = chain ? `Organization ${chain}` : 'Accounts';
  if (problem) return `PROBLEM  ${name}: ${problem}`;
  const old = later
    ? `, ${later} of them sealed later, so nothing proves what they said before`
    : '';
  return `OK       ${name}: ${checked} ${checked === 1 ? 'event' : 'events'}${old}`;
}

async function main() {
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
  try {
    const whole = await verifyTrail(db, sealKey(config.SECRET_KEY), (report) =>
      console.log(describe(report)),
    );
    console.log(
      whole
        ? 'Every event is as it was sealed. A database put back to an older copy would look the same, so compare the numbers with your last check.'
        : 'The audit trail is not whole. See the problems above.',
    );
    if (!whole) process.exitCode = 1;
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  // Messages of the database can hold values, so only the kind of error is shown.
  const known = error instanceof Error && error.message.startsWith('Check these settings');
  console.error(known ? error.message : `Could not check the trail (${nameOf(error)}).`);
  process.exitCode = 1;
});
const nameOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
