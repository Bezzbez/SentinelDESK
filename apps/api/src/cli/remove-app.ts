import { createDatabase } from '@sentineldesk/database';
import { ZodError } from 'zod';
import { loadConfig } from '../core/config';
import { smtpMail } from '../core/mail';
import { factorRemovedMail } from '../modules/auth/person';
import { removeAuthenticator } from './admin';

/** Run it only after making sure who asks, for example in a video call with their admin. */
async function main([email, ...rest]: string[]) {
  if (!email || rest.length) throw new Error('Use: pnpm account:remove-app email@example.com');
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL, { secretKey: config.SECRET_KEY });
  try {
    await removeAuthenticator(db, email);
    console.log('Removed. They sign in with their password, then add a new app.');
    const mail = smtpMail(config.SMTP_URL, config.MAIL_FROM);
    await mail(factorRemovedMail(email.trim().toLowerCase(), config.WEB_ORIGIN)).catch(() =>
      console.error('The email about it could not be sent. Tell them yourself.'),
    );
  } finally {
    await db.close();
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  if (error instanceof ZodError) error.issues.forEach((issue) => console.error(issue.message));
  else console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
