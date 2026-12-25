import { sealKeysOf } from '../core/crypto';
import { type Report, verifyTrail } from './audit-trail';
import { findKey } from './keys';
import { readOptions, runCommand } from './run';

/** Compare the numbers with those of an earlier run: they only ever grow. */
function describe({ chain, checked, removed, later, problem }: Report) {
  const name = chain ? `Organization ${chain}` : 'Accounts';
  if (problem) return `PROBLEM  ${name}: ${problem}`;
  const old = later
    ? `, ${later} of them sealed later, so nothing proves what they said before`
    : '';
  const gone = removed ? `, the first ${removed} of them removed because they were old enough` : '';
  return `OK       ${name}: ${checked} ${checked === 1 ? 'event' : 'events'}${gone}${old}`;
}

/**
 * --key: as it was when this key was in use, for a backup from before a change of the key. The keys
 * that came after it are left out, so that only a trail from that time looks right.
 */
await runCommand(async (db, config) => {
  const name = readOptions(process.argv.slice(2), [], ['--key']).get('--key');
  const all = [config.SECRET_KEY, ...config.OLD_SECRET_KEYS];
  if (name !== undefined) all.splice(0, all.indexOf(findKey(config, name)));
  const [SECRET_KEY = config.SECRET_KEY, ...OLD_SECRET_KEYS] = all;
  const whole = await verifyTrail(db, sealKeysOf({ SECRET_KEY, OLD_SECRET_KEYS }), (report) =>
    console.log(describe(report)),
  );
  console.log(
    whole
      ? 'Every event is as it was sealed. A database put back to an older copy would look the same, so compare the numbers with your last check.'
      : 'The audit trail is not whole. See the problems above.',
  );
  return whole;
}, 'Could not check the trail');
