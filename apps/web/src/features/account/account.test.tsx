import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { empty, failure, json, renderPage } from '@/test/render';
import { NewEmail } from '../door/new-email';
import { AppSection } from './app-section';
import { EmailSection } from './email-section';

vi.mock('next/navigation', () => {
  const router = { replace: vi.fn(), push: vi.fn() };
  return { useRouter: () => router };
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const old = 'leo@halden.example';
const token = 'b'.repeat(43);

test('new email: sends nothing before both fields are right, then says where the link went', async () => {
  const { requests } = renderPage(<EmailSection email={old} />, { 'POST /me/email': empty });
  press('Change the email address');
  type('New email address', 'not an email');
  type('Your password', 'secret words');
  type(/^Code/, '123456');
  press('Send the link');
  await screen.findByText('Enter a valid email address.');
  expect(requests).toEqual([]);
  type('New email address', 'leo@norrvik.example');
  press('Send the link');
  await screen.findByText(/We sent a link to leo@norrvik\.example/);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText(old), 'nothing changed yet').toBeTruthy();
});

test('new email: a wrong password is explained at its field', async () => {
  const message = "That isn't your current password. Try again.";
  renderPage(<EmailSection email={old} />, {
    'POST /me/email': failure(400, 'WRONG_PASSWORD', message, { password: message }),
  });
  press('Change the email address');
  type('New email address', 'leo@norrvik.example');
  type('Your password', 'wrong');
  type(/^Code/, '123456');
  press('Send the link');
  await waitFor(() =>
    expect(screen.getByLabelText('Your password').getAttribute('aria-invalid')).toBe('true'),
  );
  expect(within(screen.getByRole('dialog')).getByText(message)).toBeTruthy();
});

const moved = {
  stage: 'full',
  user: {
    id: '3f0e6c1e-7f0b-4c43-9d53-0a3f5b1f2c11',
    name: 'Leo Brandt',
    email: 'leo@norrvik.example',
    isPlatformAdmin: false,
  },
  organizations: [],
};

test('the link: waits for a click, takes the token out of the address, then confirms', async () => {
  window.history.replaceState(null, '', `/new-email#${token}`);
  const { requests } = renderPage(<NewEmail />, { 'POST /me/email/confirm': json(moved) });
  await screen.findByRole('button', { name: 'Use this address' });
  expect(window.location.hash).toBe('');
  expect(requests).toEqual([]);
  press('Use this address');
  await screen.findByRole('heading', { name: 'Your email address is changed' });
  expect(screen.getByText('leo@norrvik.example')).toBeTruthy();
});

test('the link: someone who is not signed in here can sign in elsewhere and come back', async () => {
  window.history.replaceState(null, '', `/new-email#${token}`);
  const { leave } = renderPage(<NewEmail />, {
    'POST /me/email/confirm': failure(401, 'SIGNED_OUT', 'Sign in first.'),
  });
  await screen.findByRole('button', { name: 'Use this address' });
  press('Use this address');
  await screen.findByText(/Sign in in another tab/);
  expect(screen.getByRole('button', { name: 'Use this address' })).toBeTruthy();
  expect(leave).not.toHaveBeenCalled();
});

test('new app: password and code first, then the key, then the recovery codes', async () => {
  const recoveryCodes = Array.from({ length: 10 }, (_, i) => `ABCDE-FGHJ${i}`);
  renderPage(<AppSection email={old} />, {
    'POST /me/authenticator': json({
      secret: 'ABCDEFGHIJKLMNOP',
      uri: 'otpauth://totp/x?secret=ABCDEFGHIJKLMNOP',
    }),
    'POST /me/authenticator/confirm': json({ recoveryCodes }),
  });
  press('Change the authenticator app');
  type('Your password', 'secret words');
  type(/^Code/, '123456');
  press('Show the new key');
  await screen.findByText('ABCD EFGH IJKL MNOP');
  type('6-digit code', '654 321');
  press('Use the new app');
  await screen.findByText(recoveryCodes[0]!);
  expect(screen.queryByText('ABCD EFGH IJKL MNOP')).toBeNull();
});

test('new app: stopping keeps the app that works', async () => {
  const { requests } = renderPage(<AppSection email={old} />, {
    'POST /me/authenticator': json({ secret: 'ABCDEFGHIJKLMNOP', uri: 'otpauth://totp/x' }),
  });
  press('Change the authenticator app');
  type('Your password', 'secret words');
  type(/^Code/, '123456');
  press('Show the new key');
  await screen.findByText('ABCD EFGH IJKL MNOP');
  press('Keep the app I have');
  expect(screen.getByRole('button', { name: 'Change the authenticator app' })).toBeTruthy();
  expect(requests).toHaveLength(1);
});
