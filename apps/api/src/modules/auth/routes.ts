import { auth } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { confirmReset, requestReset } from './password-reset';
import { confirmSetup, startSetup, verifyCode } from './second-factor';
import { signIn } from './sign-in';

export const authRoutes: Route[] = [
  route(auth.signIn, 'public', signIn),
  route(auth.verifyCode, 'any-stage', verifyCode),
  route(auth.startSetup, 'any-stage', startSetup),
  route(auth.confirmSetup, 'any-stage', confirmSetup),
  route(auth.signOut, 'any-stage', async ({ db, session, security, clearSession }) => {
    await endSessions(db.accounts, session.user.id, { ids: [session.id] });
    clearSession();
    await security('signed_out', session.user.id);
  }),
  route(auth.requestReset, 'public', requestReset),
  route(auth.confirmReset, 'public', confirmReset),
];
