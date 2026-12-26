import { createDatabase } from '@sentineldesk/database';
import { pino } from 'pino';
import { createApp, describeError } from './core/app';
import { loadConfig } from './core/config';
import { checkKeysAtStart } from './core/keys';
import { createLimits } from './core/limits';
import { smtpMail } from './core/mail';
import { startReminders } from './modules/notifications/reminders';
import { removeOldRecords } from './modules/retention/remove-old';
import { routes } from './routes';

const config = loadConfig();
const log = pino({ base: undefined });
const db = createDatabase(config.DATABASE_URL, {
  secretKey: config.SECRET_KEY,
  onBrokenChain: (organizationId) =>
    log.error({ organizationId }, 'audit trail changed outside the app: run pnpm audit:verify'),
});
if (!(await checkKeysAtStart(db, config, log))) process.exit(1);
const limits = createLimits(config.DATABASE_URL, (error) =>
  log.error({ error: describeError(error) }, 'database connection lost'),
);
const mail = smtpMail(config.SMTP_URL, config.MAIL_FROM);

// Loopback only: browsers reach the API through the web app.
const server = createApp({ config, db, limits, mail, log }, routes).listen(
  config.API_PORT,
  '127.0.0.1',
  () => log.info({ port: config.API_PORT }, 'API ready'),
);

// The web app keeps its connections and uses them again. If this side hung up on an idle one, as Node
// does after some seconds, a request on its way at that moment would fail. So only the web app does.
server.keepAliveTimeout = 0;

const stopReminders = startReminders(db, log, 60_000, (signal) =>
  removeOldRecords(db, config, log, { signal }),
);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    server.close(() => {
      void stopReminders()
        .then(() => Promise.all([db.close(), limits.close()]))
        .then(() => process.exit(0));
    });
  });
