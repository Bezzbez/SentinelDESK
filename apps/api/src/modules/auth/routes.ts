import { auth } from '@sentineldesk/contracts';
import { route, type Route } from '../../core/route';
import { endSessions } from '../../core/sessions';
import { confirmEmail, requestSetupLink } from './email-proof';
import { confirmReset, requestReset } from './password-reset';
import { confirmSetup, startSetup, verifyCode } from './second-factor';
import { signIn } from './sign-in';

export const authRoutes: Route[] = [
  route(auth.signIn, 'public', signIn),
  route(auth.verifyCode, 'any-stage', verifyCode),
  route(auth.requestSetupLink, 'any-stage', requestSetupLink),
  route(auth.confirmEmail, 'public', confirmEmail),
  route(auth.startSetup, 'any-stage', startSetup),
  route(auth.confirmSetup, 'any-stage', confirmSetup),
  route(auth.signOut, 'any-stage', async (c) => {
    await endSessions(c.db.accounts, c.session.user.id, { ids: [c.session.id] });
    c.clearSession();
    if (!c.body.keepInvitation) c.forgetInvitation();
    await c.security('signed_out', c.session.user.id);
  }),
  route(auth.requestReset, 'public', requestReset),
  route(auth.confirmReset, 'public', confirmReset),
];
