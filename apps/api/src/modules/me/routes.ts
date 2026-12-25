import { me } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { confirmAuthenticator, startAuthenticator } from './change-app';
import { confirmEmail, requestEmail } from './change-email';
import {
  changePassword,
  describeMe,
  endMySessions,
  listSessions,
  rename,
  renewRecoveryCodes,
} from './service';

/** docs/architecture.md: entering the password again also gives the session a new id. */
export const meRoutes: Route[] = [
  route(me.get, 'any-stage', ({ db, session }) => describeMe(db, session)),
  route(me.update, 'session', rename),
  route(me.changePassword, 'session', changePassword),
  route(me.renewRecoveryCodes, 'session', renewRecoveryCodes),
  route(me.requestEmail, 'session', requestEmail),
  route(me.confirmEmail, 'session', confirmEmail),
  route(me.startAuthenticator, 'session', startAuthenticator),
  route(me.confirmAuthenticator, 'session', confirmAuthenticator),
  route(me.sessions, 'session', listSessions),
  route(me.endSessions, 'session', endMySessions),
];
