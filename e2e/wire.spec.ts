import { connect } from 'node:net';
import { expect, test } from '@playwright/test';

const web = Number(new URL(process.env.E2E_WEB!).port);
// playwright.config.ts: the API always listens 1000 above the web app.
const api = web + 1000;

/** Sends exactly these bytes and gives the status of every answer on that connection. */
function send(port: number, lines: string[], body = ''): Promise<string[]> {
  return new Promise((resolve, reject) => {
    let answer = '';
    const socket = connect(port, '127.0.0.1', () =>
      socket.write([...lines, '', body].join('\r\n')),
    );
    socket.setTimeout(1_500, () => socket.destroy());
    socket.on('data', (data) => (answer += data.toString('latin1')));
    socket.on('error', reject);
    socket.on('close', () =>
      resolve([...answer.matchAll(/^HTTP\/1\.1 (\d{3})/gm)].map(([, status]) => status!)),
    );
  });
}

const hidden = 'GET /api/v1/nowhere HTTP/1.1\r\nHost: localhost\r\n\r\n';
const start = ['POST /api/v1/auth/sign-in HTTP/1.1', 'Host: localhost'];

/** ASVS V4.2.1: two servers must never disagree about where a request ends. */
const unclear: [string, string[], string][] = [
  [
    'a length and chunks',
    ['Content-Length: 5', 'Transfer-Encoding: chunked'],
    `0\r\n\r\n${hidden}`,
  ],
  [
    'chunks and a length',
    ['Transfer-Encoding: chunked', 'Content-Length: 5'],
    `0\r\n\r\n${hidden}`,
  ],
  ['two lengths', ['Content-Length: 0', `Content-Length: ${hidden.length}`], hidden],
  ['a list of lengths', [`Content-Length: 0, ${hidden.length}`], hidden],
  ['a length with a sign', [`Content-Length: +${hidden.length}`], hidden],
  ['an unknown encoding', ['Transfer-Encoding: xchunked'], `0\r\n\r\n${hidden}`],
  ['chunks that are not last', ['Transfer-Encoding: chunked, identity'], `0\r\n\r\n${hidden}`],
  ['a space before the colon', ['Transfer-Encoding : chunked'], `0\r\n\r\n${hidden}`],
  ['a chunk size that is no number', ['Transfer-Encoding: chunked'], `0x0\r\n\r\n${hidden}`],
];

for (const [server, port] of [
  ['the web app', web],
  ['the API', api],
] as const)
  test(`${server} refuses a request whose end is unclear`, async () => {
    for (const [name, headers, body] of unclear)
      expect(await send(port, [...start, ...headers], body), name).toEqual(['400']);
  });

test('a request hidden in the body of another is never answered', async () => {
  const { length } = hidden;
  const chunked = `${length.toString(16)}\r\n${hidden}\r\n0\r\n\r\n`;
  for (const [headers, body] of [
    [[`Content-Length: ${length}`], hidden],
    [['Transfer-Encoding: chunked'], chunked],
  ] as const) {
    const first = await send(web, ['GET /api/v1/me HTTP/1.1', 'Host: localhost', ...headers], body);
    expect(first).toHaveLength(1);
    // Left in the connection between the two servers, it would give someone else a 404.
    const next = await Promise.all(
      Array.from({ length: 10 }, () => send(web, ['GET /api/v1/me HTTP/1.1', 'Host: localhost'])),
    );
    expect(next.flat()).toEqual(Array(10).fill('401'));
  }
});
