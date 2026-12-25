import { z } from 'zod';
import {
  AppCode,
  Email,
  FactorCode,
  Id,
  Name,
  NewPassword,
  Password,
  Role,
  Slug,
  Timestamp,
  Token,
} from './common';
import { endpoint } from './endpoint';

/** setup: must add an authenticator app. code: must enter a code. full: signed in. */
export const SessionStage = z.enum(['setup', 'code', 'full']);
export type SessionStage = z.infer<typeof SessionStage>;

const Next = z.strictObject({ stage: SessionStage });

export const Me = z.strictObject({
  stage: SessionStage,
  user: z.strictObject({
    id: Id,
    name: z.string(),
    email: z.string(),
    isPlatformAdmin: z.boolean(),
  }),
  organizations: z.array(
    z.strictObject({ name: z.string(), slug: Slug, role: Role, membershipId: Id }),
  ),
});
export type Me = z.infer<typeof Me>;

export const SessionInfo = z.strictObject({
  id: Id,
  userAgent: z.string(),
  createdAt: Timestamp,
  lastUsedAt: Timestamp,
  current: z.boolean(),
});

export const auth = {
  signIn: endpoint({
    method: 'POST',
    path: '/auth/sign-in',
    body: z.strictObject({ email: Email, password: Password }),
    response: Next,
  }),
  /** Finishes signing in when stage is code. */
  verifyCode: endpoint({
    method: 'POST',
    path: '/auth/code',
    body: z.strictObject({ code: FactorCode }),
    response: Next,
  }),
  /** When stage is setup and starting is refused: emails a link that shows whose account it is. */
  requestSetupLink: endpoint({ method: 'POST', path: '/auth/setup/email' }),
  /** The link from that email. signedIn: this browser can go on. Otherwise it signs in first. */
  confirmEmail: endpoint({
    method: 'POST',
    path: '/auth/setup/email/confirm',
    body: z.strictObject({ token: Token }),
    response: z.strictObject({ signedIn: z.boolean() }),
  }),
  /**
   * Starts adding an authenticator app when stage is setup. Refused with CONFIRM_EMAIL_FIRST until
   * this browser used a link that was sent to the account's email.
   */
  startSetup: endpoint({
    method: 'POST',
    path: '/auth/setup',
    response: z.strictObject({ secret: z.string(), uri: z.string() }),
  }),
  /** Finishes setup. The recovery codes are shown this one time. */
  confirmSetup: endpoint({
    method: 'POST',
    path: '/auth/setup/confirm',
    body: z.strictObject({ code: AppCode }),
    response: z.strictObject({ recoveryCodes: z.array(z.string()) }),
  }),
  /** keepInvitation: to sign in as the person that this browser's invitation is for. */
  signOut: endpoint({
    method: 'POST',
    path: '/auth/sign-out',
    body: z.strictObject({ keepInvitation: z.boolean().default(false) }),
  }),
  /** Always answers 204, whether or not the email exists. */
  requestReset: endpoint({
    method: 'POST',
    path: '/auth/password-reset',
    body: z.strictObject({ email: Email }),
  }),
  confirmReset: endpoint({
    method: 'POST',
    path: '/auth/password-reset/confirm',
    body: z.strictObject({ token: Token, password: NewPassword }),
  }),
  /**
   * POST so the token stays out of URLs and logs. For someone with an account the browser keeps the
   * invitation in a cookie that no script can read. Without a token, that one is opened.
   */
  openInvitation: endpoint({
    method: 'POST',
    path: '/auth/invitation',
    body: z.strictObject({ token: Token.optional() }),
    response: z.strictObject({
      id: Id,
      organization: z.string(),
      email: z.string(),
      role: Role,
      /** true: sign in as this email, then accept. false: accept with a name and password. */
      hasAccount: z.boolean(),
      /** Who runs the organization now. Empty when nobody does. */
      admins: z.array(z.strictObject({ name: z.string(), email: z.string() })),
    }),
  }),
  /**
   * Without an account: needs name and password. With one: needs a full session for that email.
   * With an id instead of a token: the invitation this browser keeps, if it is still that one.
   */
  acceptInvitation: endpoint({
    method: 'POST',
    path: '/auth/invitation/accept',
    body: z
      .strictObject({
        token: Token.optional(),
        id: Id.optional(),
        name: Name.optional(),
        password: NewPassword.optional(),
      })
      .refine(({ token, id }) => !token !== !id, 'Send a token or an id.'),
    response: z.strictObject({ slug: Slug }),
  }),
};

export const me = {
  /** Works at every session stage, so the web app knows what to show. */
  get: endpoint({ method: 'GET', path: '/me', response: Me }),
  update: endpoint({
    method: 'PATCH',
    path: '/me',
    body: z.strictObject({ name: Name }),
    response: Me,
  }),
  changePassword: endpoint({
    method: 'POST',
    path: '/me/password',
    body: z.strictObject({ currentPassword: Password, newPassword: NewPassword }),
  }),
  renewRecoveryCodes: endpoint({
    method: 'POST',
    path: '/me/recovery-codes',
    body: z.strictObject({ password: Password, code: FactorCode }),
    response: z.strictObject({ recoveryCodes: z.array(z.string()) }),
  }),
  /**
   * Sends a link to the new address. Nothing changes until it is opened. The answer is the same
   * when that address already has an account.
   */
  requestEmail: endpoint({
    method: 'POST',
    path: '/me/email',
    body: z.strictObject({ email: Email, password: Password, code: FactorCode }),
  }),
  /** The link from that email, in a browser where the same person is signed in. */
  confirmEmail: endpoint({
    method: 'POST',
    path: '/me/email/confirm',
    body: z.strictObject({ token: Token }),
    response: Me,
  }),
  /** Starts moving to another authenticator app. The current one works until that is finished. */
  startAuthenticator: endpoint({
    method: 'POST',
    path: '/me/authenticator',
    body: z.strictObject({ password: Password, code: FactorCode }),
    response: z.strictObject({ secret: z.string(), uri: z.string() }),
  }),
  /** Finishes it with a code from the new app. The recovery codes are shown this one time. */
  confirmAuthenticator: endpoint({
    method: 'POST',
    path: '/me/authenticator/confirm',
    body: z.strictObject({ code: AppCode }),
    response: z.strictObject({ recoveryCodes: z.array(z.string()) }),
  }),
  sessions: endpoint({
    method: 'GET',
    path: '/me/sessions',
    response: z.strictObject({ sessions: z.array(SessionInfo) }),
  }),
  /** Ends the listed sessions, or every other one when ids is left out. */
  endSessions: endpoint({
    method: 'POST',
    path: '/me/sessions/end',
    body: z.strictObject({ password: Password, ids: z.array(Id).min(1).max(20).optional() }),
  }),
};
