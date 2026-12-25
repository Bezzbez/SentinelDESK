import { type KeyUse, keysInUse } from './keys';
import { runCommand } from './run';

/** Names of keys and numbers, never a key. */
function describe(key: KeyUse, unnamed: number): string[] {
  const { id, place, secrets, accountEvents, organizationEvents, ends } = key;
  const lines = [`Key ${id}, ${place}`];
  if (place === 'in use') lines.push(`  Authenticator secrets: ${secrets}`);
  else if (secrets)
    lines.push(`  Authenticator secrets: ${secrets} still need it. Run "pnpm keys:renew"`);
  else if (unnamed)
    lines.push(`  Authenticator secrets: ${unnamed} do not say which key. Run "pnpm keys:renew"`);
  else lines.push('  Authenticator secrets: no longer needed');
  lines.push(
    `  Seals: ${accountEvents} account events, ${organizationEvents} events of organizations`,
  );
  if (place === 'old')
    lines.push(
      accountEvents + organizationEvents
        ? '  Still needed to check these seals, for as long as the events are kept'
        : '  No longer needed for seals',
    );
  if (place !== 'in use' && ends)
    lines.push(`  ${ends} trails end with it. Run "pnpm keys:take-over"`);
  return lines;
}

await runCommand(async (db, config) => {
  const { keys, unnamed } = await keysInUse(db, config);
  for (const key of keys) console.log(describe(key, unnamed).join('\n'));
  if (keys.length === 1 && unnamed)
    console.log(`${unnamed} authenticator secrets do not say which key. Run "pnpm keys:renew"`);
  const missing = keys.filter(
    ({ place, ...use }) =>
      place === 'not in the settings' &&
      use.secrets + use.accountEvents + use.organizationEvents + use.ends,
  );
  if (missing.length)
    console.log(
      'PROBLEM  Something needs a key that is not in the settings: add it to OLD_SECRET_KEYS.',
    );
  return !missing.length;
});
