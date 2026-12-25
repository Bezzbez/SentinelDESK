import { QueryClient } from '@tanstack/react-query';
import { cookies, headers } from 'next/headers';
import { reachApiThrough } from '@/lib/api';
import { addressHeader } from '@/lib/first-address';
import { meQuery } from '@/lib/me-query';
import { unreadQuery } from '../notifications/queries';
import { asksOf } from './asks';
import type { FirstAnswer } from './prepare';

/** The browser asks by itself when the API takes longer, so a page never waits long for this. */
const timeLimit = 2_000;

/**
 * Asks the API as the visitor: with their own session and their own network address, by which it
 * limits requests. Only the cookie of the session is passed on, and nothing is ever kept.
 */
reachApiThrough(async (path, init) => {
  const [visitor, jar] = await Promise.all([headers(), cookies()]);
  return fetch(process.env.API_ORIGIN + path, {
    ...init,
    headers: {
      Accept: 'application/json',
      Cookie: `__Host-session=${jar.get('__Host-session')?.value}`,
      'X-Forwarded-For': visitor.get('x-forwarded-for')!,
    },
    signal: AbortSignal.timeout(timeLimit),
  });
});

/**
 * The answers for the page that the browser is loading, so that it arrives with its data. Empty
 * when there is any doubt, such as a session that ended or still needs its code: then the browser
 * asks the API itself and shows what that says.
 */
export async function firstView(): Promise<FirstAnswer[]> {
  const [visitor, jar] = await Promise.all([headers(), cookies()]);
  const address = visitor.get(addressHeader);
  if (
    // Not for the parts of pages that Next loads later: the browser has its own data by then.
    visitor.get('sec-fetch-dest') !== 'document' ||
    !visitor.get('x-forwarded-for') ||
    !/^[\w-]{43}$/.test(jar.get('__Host-session')?.value ?? '') ||
    !address
  )
    return [];

  // One for each request, so that nobody can ever get the answers of someone else.
  const client = new QueryClient();
  const { pathname, searchParams } = new URL(address, 'http://page');
  const org = /^\/o\/([^/]+)/.exec(pathname)?.[1];
  await Promise.all([
    client.prefetchQuery(meQuery),
    ...(org ? [client.prefetchQuery(unreadQuery(org))] : []),
    ...asksOf(pathname, searchParams).map((ask) => ask(client)),
  ]);
  if (client.getQueryData(meQuery.queryKey)?.stage !== 'full') return [];
  return client
    .getQueryCache()
    .getAll()
    .filter(({ state }) => state.status === 'success')
    .map(({ queryKey, state }) => ({ key: queryKey, data: state.data }));
}
