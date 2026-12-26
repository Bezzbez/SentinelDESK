import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { Announcer } from '@/components/announcer';
import { createQueryClient } from '@/lib/query-client';

// The test browser has no layout, so nothing to scroll.
Element.prototype.scrollIntoView ??= () => {};

/** Renders with everything the pages expect around them, and a stand-in for the API. */
export function renderPage(
  page: ReactNode,
  answers: Record<string, () => Response | Promise<Response>>,
) {
  const requests: { route: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const route = `${init.method} ${url.replace('/api/v1', '')}`;
    requests.push({ route, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const answer = answers[route];
    if (!answer) throw new Error(`No answer for ${route}`);
    return answer();
  });
  const leave = vi.fn();
  const client = createQueryClient(leave);
  render(
    <QueryClientProvider client={client}>
      <Announcer>{page}</Announcer>
    </QueryClientProvider>,
  );
  return { requests, leave, client };
}

export const json =
  (body: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(body), { status });
export const empty = () => new Response(null, { status: 204 });
export const failure = (status: number, code: string, message: string, fields?: object) =>
  json({ error: { code, message, ...(fields && { fields }), requestId: 'r1' } }, status);
