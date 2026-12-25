import { createDatabase, type Database } from '@sentineldesk/database';
import { type Config, loadConfig } from '../core/config';

/** What someone typed wrongly, or has to do first. Its text may be shown. */
export class UsageError extends Error {}

/** Runs a command for whoever runs the server. `work` returns whether all is well. */
export async function runCommand(
  work: (db: Database, config: Config) => Promise<boolean>,
  failed = 'Could not finish',
) {
  try {
    const config = loadConfig();
    const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
    try {
      if (!(await work(db, config))) process.exitCode = 1;
    } finally {
      await db.close();
    }
  } catch (error) {
    // Messages of the database can hold values, so only the kind of error is shown.
    const known =
      error instanceof UsageError ||
      (error instanceof Error && error.message.startsWith('Check these settings'));
    const kind = error instanceof Error ? error.name : typeof error;
    console.error(known ? error.message : `${failed} (${kind}).`);
    process.exitCode = 1;
  }
}

/** The value after `name`, such as the one of `--key ab12cd34`. */
export function readOptions(given: string[], flags: string[], withValue: string[]) {
  const options = new Map<string, string>();
  for (let i = 0; i < given.length; i++) {
    const name = given[i]!;
    if (flags.includes(name)) options.set(name, '');
    else if (withValue.includes(name) && given[i + 1]) options.set(name, given[++i]!);
    else throw new UsageError(`Unknown option. Known: ${[...flags, ...withValue].join(', ')}`);
  }
  return options;
}
