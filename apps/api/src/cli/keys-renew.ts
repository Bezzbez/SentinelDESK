import { runCommand } from './run';
import { renewSecrets } from './keys';

await runCommand(async (db, config) => {
  const { renewed, unreadable } = await renewSecrets(db, config);
  console.log(
    `Encrypted the authenticator secrets of ${renewed} ${renewed === 1 ? 'person' : 'people'} with the key in use.`,
  );
  if (!unreadable.length) return true;
  console.log(
    `PROBLEM  No key in the settings opens those of ${unreadable.length}. Add the right key, or let them add their app again ("pnpm account:remove-app"). Ids: ${unreadable.join(', ')}`,
  );
  return false;
});
