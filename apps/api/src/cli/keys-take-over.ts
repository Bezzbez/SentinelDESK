import { readOptions, runCommand, UsageError } from './run';
import { takeOverTrail } from './keys';

/** --from: another key than the newest old one, for an older backup. --key-lost: without any. */
await runCommand(async (db, config) => {
  const options = readOptions(process.argv.slice(2), ['--key-lost'], ['--from']);
  const lost = options.has('--key-lost');
  if (!config.OLD_SECRET_KEYS.length && !lost)
    throw new UsageError(
      'Put the key that was used until now into OLD_SECRET_KEYS, and the new one into SECRET_KEY.',
    );
  const results = await takeOverTrail(db, config, { from: options.get('--from'), lost });
  const trails = (count: number) => `${count} ${count === 1 ? 'trail' : 'trails'}`;
  console.log(
    `${trails(results.done)} taken over, ${results.already} already on the key in use. The API can start with the new key now.`,
  );
  if (results.done && results.already)
    console.log(
      'If an earlier run went to its end, none should have been left. Then look at the trail: someone may have used the replaced key.',
    );
  if (results.lost)
    console.log(
      `${trails(results.lost)} without the key: the next event of each says for ever that nothing proves the end before it.`,
    );
  if (results['other key'])
    console.log(
      `PROBLEM  ${trails(results['other key'])} sealed with another key. "pnpm keys:status" names it. Put it first in OLD_SECRET_KEYS, or name it with "--from".`,
    );
  return !results['other key'];
});
