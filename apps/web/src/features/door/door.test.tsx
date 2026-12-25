import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { forgetInvitation, noteInvitation } from '@/lib/kept-invitation';
import { failure, empty, json, renderPage } from '@/test/render';
import { ConfirmEmail } from './confirm-email';
import { InvitationPage } from './invitation';
import { ResetPassword } from './reset-password';
import { SetupStep } from './setup-step';
import { SignIn } from './sign-in';

const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => {
  const router = { replace, push: vi.fn() };
  return { useRouter: () => router };
});

beforeEach(() => replace.mockReset());
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const token = 'a'.repeat(43);
const someone = (stage: string) => ({
  stage,
  user: {
    id: '3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f2c11',
    name: 'Leo Brandt',
    email: 'leo@halden.example',
    isPlatformAdmin: false,
  },
  organizations: [],
});

test('sign in: checks the fields first, ties errors to them and sends nothing', async () => {
  const { requests } = renderPage(<SignIn />, {});
  type('Email', 'not an email');
  press('Sign in');
  const email = screen.getByLabelText('Email');
  await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
  expect(email.getAttribute('aria-describedby')).toContain(
    screen.getByText('Enter a valid email address.').closest('p')?.id,
  );
  expect(requests).toEqual([]);
});

test('sign in: a wrong password is explained, empties the password and stays here', async () => {
  const { leave } = renderPage(<SignIn />, {
    'POST /auth/sign-in': failure(401, 'WRONG_SIGN_IN', "That doesn't match."),
  });
  type('Email', 'leo@halden.example');
  type('Password', 'wrong');
  press('Sign in');
  await screen.findByText("That doesn't match.");
  expect(screen.getByLabelText<HTMLInputElement>('Password').value).toBe('');
  expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('leo@halden.example');
  expect(leave).not.toHaveBeenCalled();
});

test('sign in: goes to the step the API names and drops data of the last person', async () => {
  const { client, requests } = renderPage(<SignIn />, {
    'POST /auth/sign-in': json({ stage: 'code' }),
  });
  client.setQueryData(['organization'], 'private');
  type('Email', ' Leo@Halden.example ');
  type('Password', ' spaces stay ');
  press('Sign in');
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/sign-in/code'));
  expect(requests[0]?.body).toEqual({ email: 'leo@halden.example', password: ' spaces stay ' });
  expect(client.getQueryData(['organization'])).toBeUndefined();
});

test('set-up: recovery codes stay until the person says they are saved', async () => {
  renderPage(<SetupStep />, {
    'GET /me': json(someone('setup')),
    'POST /auth/setup': json({ secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/x?secret=J' }),
    'POST /auth/setup/confirm': json({ recoveryCodes: ['ABCDE-FGHJK', 'LMNPQ-RSTUV'] }),
  });
  await screen.findByText('JBSW Y3DP EHPK 3PXP');
  type('6-digit code', '123 456');
  press('Confirm the app');
  await screen.findByText('ABCDE-FGHJK');

  press('Open your workspace');
  await screen.findByText('Save the codes first, then tick this box.');
  expect(replace).not.toHaveBeenCalled();

  fireEvent.click(screen.getByLabelText('I saved these codes in a safe place'));
  press('Open your workspace');
  expect(replace).toHaveBeenCalledWith('/');
});

test('set-up: an account without an app needs a link from its email first', async () => {
  let answer = empty;
  const { requests } = renderPage(<SetupStep />, {
    'GET /me': json(someone('setup')),
    'POST /auth/setup': failure(403, 'CONFIRM_EMAIL_FIRST', 'Open the link first.'),
    'POST /auth/setup/email': () => answer(),
  });
  await screen.findByRole('heading', { name: 'Confirm your email first' });
  expect(requests.map(({ route }) => route)).not.toContain('POST /auth/setup/email');
  press('Send the link');
  await screen.findByRole('heading', { name: 'Check your email' });
  answer = failure(429, 'TOO_MANY', 'Too many tries. Wait a little.');
  press('Send another link');
  await screen.findByText('Too many tries. Wait a little.');
  screen.getByRole('heading', { name: 'Check your email' });
});

test.each([
  [true, '/sign-in/setup'],
  [false, '/sign-in?from=confirmed'],
])('confirm: with signedIn %s the button leads to %s', async (signedIn, path) => {
  window.history.replaceState(null, '', `/confirm#${token}`);
  const { requests } = renderPage(<ConfirmEmail />, {
    'POST /auth/setup/email/confirm': json({ signedIn }),
  });
  expect(window.location.hash).toBe('');
  await screen.findByRole('heading', { name: 'Confirm your email' });
  expect(requests).toEqual([]);
  press('It was me, go on');
  await waitFor(() => expect(replace).toHaveBeenCalledWith(path));
  expect(requests[0]?.body).toEqual({ token });
});

test('confirm: a link that no longer works leads to signing in again', async () => {
  window.history.replaceState(null, '', `/confirm#${token}`);
  renderPage(<ConfirmEmail />, {
    'POST /auth/setup/email/confirm': failure(400, 'LINK_NOT_VALID', 'This link no longer works.'),
  });
  press('It was me, go on');
  await screen.findByText('This link no longer works.');
  expect(screen.getByRole('link', { name: 'Sign in to get a new link' })).toBeTruthy();
});

test('reset: sends the token from the address, and shows why a password is refused', async () => {
  window.history.replaceState(null, '', `/reset#${token}`);
  let answer = failure(400, 'INVALID', 'Check it.', { password: 'This one is too common.' });
  const { requests } = renderPage(<ResetPassword />, {
    'POST /auth/password-reset/confirm': () => answer(),
  });
  expect(window.location.hash).toBe('');
  type('New password', 'password1234');
  press('Save the new password');
  await screen.findByText('This one is too common.');

  answer = empty;
  type('New password', 'four quiet green lamps');
  press('Save the new password');
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/sign-in?from=reset'));
  expect(requests.at(-1)?.body).toEqual({ token, password: 'four quiet green lamps' });
});

test('reset: without a token there is a way to get a new link', () => {
  renderPage(<ResetPassword />, {});
  expect(screen.getByRole('link', { name: 'Send a new link' }).getAttribute('href')).toBe(
    '/forgot-password',
  );
});

const priya = { name: 'Priya Raman', email: 'priya@halden.example' };
const invitationId = '01890a5d-ac96-774b-bcce-b302099a8057';
const invitation = (hasAccount: boolean, more: { role?: string; admins?: object[] } = {}) =>
  json({
    id: invitationId,
    organization: 'Halden Systems',
    email: 'leo@halden.example',
    role: 'member',
    hasAccount,
    admins: [priya],
    ...more,
  });

test('invitation: names who runs the organization before joining', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  renderPage(<InvitationPage />, { 'POST /auth/invitation': invitation(false) });
  const admins = await screen.findByRole('region', { name: 'Who runs this organization' });
  expect(admins.textContent).toContain('Priya Raman');
  expect(admins.textContent).toContain('priya@halden.example');
});

test.each([
  ['admin', 'You would be the first. You decide who else gets in.'],
  ['member', 'Ask the person who invited you who runs it before you join.'],
])('invitation: tells a future %s that there is no admin yet', async (role, words) => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(false, { role, admins: [] }),
  });
  await screen.findByRole('heading', { name: 'This organization has no admin yet' });
  screen.getByText(words);
});

test('invitation: a new person sets a name and password, then signs in', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  const { requests } = renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(false),
    'POST /auth/invitation/accept': json({ slug: 'halden' }),
  });
  await screen.findByRole('heading', { name: 'Join Halden Systems' });
  type('Your name', 'Leo Brandt');
  type('Choose a password', 'four quiet green lamps');
  press('Create your account');
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/sign-in?from=joined'));
  expect(requests.at(-1)?.body).toEqual({
    token,
    name: 'Leo Brandt',
    password: 'four quiet green lamps',
  });
});

test('invitation: someone signed out keeps it only for the sign-in, then joins', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(true),
    'GET /me': failure(401, 'SIGNED_OUT', 'Sign in to continue.'),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Sign in to join' }));
  // Only a note stays where a script could read it. The invitation is in the API's cookie.
  expect(window.sessionStorage.length).toBe(1);
  expect(JSON.stringify(window.sessionStorage)).toMatch(/^\{"sentineldesk.invitation":"\d+"\}$/);
  cleanup();

  const signIn = renderPage(<SignIn />, { 'POST /auth/invitation': invitation(true) });
  const email = await screen.findByDisplayValue('leo@halden.example');
  expect(email).toBe(screen.getByLabelText('Email'));
  expect(document.activeElement).toBe(screen.getByLabelText('Password'));
  expect(signIn.requests).toEqual([{ route: 'POST /auth/invitation', body: {} }]);
  cleanup();

  const { requests } = renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(true),
    'GET /me': json(someone('full')),
    'POST /auth/invitation/accept': json({ slug: 'halden' }),
  });
  expect(window.sessionStorage.length).toBe(0);
  fireEvent.click(await screen.findByRole('button', { name: 'Join Halden Systems' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/o/halden'));
  expect(requests[0]).toEqual({ route: 'POST /auth/invitation', body: {} });
  // The one that was shown, and not whatever the cookie holds by now.
  expect(requests.at(-1)?.body).toEqual({ id: invitationId });
});

test('invitation: someone signed in as the invited person joins with the link itself', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  const { requests } = renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(true),
    'GET /me': json(someone('full')),
    'POST /auth/invitation/accept': json({ slug: 'halden' }),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Join Halden Systems' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/o/halden'));
  expect(requests.at(-1)?.body).toEqual({ token });
});

test('sign in: an invitation never replaces what someone typed, and its loss is no problem', async () => {
  noteInvitation();
  renderPage(<SignIn />, { 'POST /auth/invitation': invitation(true) });
  type('Email', 'priya@halden.example');
  await new Promise((done) => setTimeout(done, 50));
  expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('priya@halden.example');
  cleanup();

  const gone = failure(404, 'INVITATION_NOT_KEPT', 'Open the link again.');
  const { leave } = renderPage(<SignIn />, { 'POST /auth/invitation': gone });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email')));
  expect(screen.queryByText('Open the link again.')).toBeNull();
  expect(leave).not.toHaveBeenCalled();
  forgetInvitation();
});

test('invitation: switching accounts keeps it, and only then', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  const me = someone('full');
  const { requests } = renderPage(<InvitationPage />, {
    'POST /auth/invitation': invitation(true),
    'GET /me': json({ ...me, user: { ...me.user, email: 'other@halden.example' } }),
    'POST /auth/sign-out': empty,
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out and switch' }));
  await waitFor(() => expect(window.sessionStorage.length).toBe(1));
  expect(requests.at(-1)?.body).toEqual({ keepInvitation: true });
  expect(JSON.stringify(window.sessionStorage)).not.toContain(token);
});

test('invitation: an account made meanwhile leads to signing in, not to an error', async () => {
  window.history.replaceState(null, '', `/invitation#${token}`);
  let hasAccount = false;
  const { leave } = renderPage(<InvitationPage />, {
    'POST /auth/invitation': () => invitation(hasAccount)(),
    'GET /me': failure(401, 'SIGNED_OUT', 'Sign in to continue.'),
    'POST /auth/invitation/accept': () => {
      hasAccount = true;
      return failure(401, 'SIGN_IN_TO_ACCEPT', 'This email already has an account.')();
    },
  });
  await screen.findByLabelText('Your name');
  type('Your name', 'Leo Brandt');
  type('Choose a password', 'four quiet green lamps');
  press('Create your account');
  await screen.findByRole('button', { name: 'Sign in to join' });
  expect(leave).not.toHaveBeenCalled();
});
