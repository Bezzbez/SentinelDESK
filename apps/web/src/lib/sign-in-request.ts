import { auth, me, type BodyInput } from '@sentineldesk/contracts';
import { ApiFailure, call } from './api';

/** Signs in, then checks that the browser kept the cookie. Outdated ones can refuse it. */
export async function requestSignIn(body: BodyInput<typeof auth.signIn>) {
  const answer = await call(auth.signIn, { body });
  await call(me.get).catch((failure: ApiFailure) => {
    if (failure.code === 'SIGNED_OUT')
      throw new ApiFailure(
        0,
        'COOKIE_REFUSED',
        "Your password is right, but this browser didn't keep the sign-in. Update the browser or use another one, and allow cookies for this site.",
      );
  });
  return answer;
}
