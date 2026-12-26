// Starts the built web app. Next keeps an X-Forwarded-For header that a visitor made up, and the
// API limits sign-in attempts by that address, so this file always replaces it with the real one.
import { createServer } from 'node:http';
import { isIP } from 'node:net';
import next from 'next';

const port = Number(process.env.PORT ?? 3000);
/** In production 127.0.0.1, so that visitors can only come through the proxy with HTTPS. */
const host = process.env.HOST;
/** How many proxies of yours stand in front of this server, such as a load balancer. */
const proxies = Number(process.env.TRUSTED_PROXIES ?? 0);
if (!Number.isInteger(proxies) || proxies < 0)
  throw new Error('TRUSTED_PROXIES must be 0 or more.');

/** Each proxy adds one address on the right. Anything further left came from the visitor. */
export function visitorAddress(header, peer, trusted) {
  if (!trusted) return peer;
  const hops = String(header ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);
  return plainAddress(hops.at(-trusted) ?? '') ?? peer;
}

/** Some load balancers add the port, which changes with every connection. */
function plainAddress(text) {
  const address = /^\[(.+)\](:\d+)?$/.exec(text)?.[1] ?? /^([\d.]+):\d+$/.exec(text)?.[1] ?? text;
  return isIP(address) ? address : undefined;
}

/** Replaces everything a visitor could claim about where a request came from. */
export function cleanHeaders(req) {
  req.headers['x-forwarded-for'] = visitorAddress(
    req.headers['x-forwarded-for'],
    req.socket.remoteAddress ?? '',
    proxies,
  );
  for (const name of ['forwarded', 'x-real-ip', 'x-forwarded-host', 'x-forwarded-proto'])
    delete req.headers[name];
}

/** Pages are only read. What the API takes is in docs/architecture.md, "API conventions". */
export function allowedMethods(url = '') {
  return url.startsWith('/api/') ? ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'] : ['GET', 'HEAD'];
}

if (import.meta.main) {
  const server = createServer();
  const app = next({ dev: false, dir: import.meta.dirname, port, httpServer: server });
  const handle = app.getRequestHandler();
  await app.prepare();
  server.on('request', (req, res) => {
    cleanHeaders(req);
    const allowed = allowedMethods(req.url);
    // Next answers some of the others with an error, such as TRACE.
    if (!allowed.includes(req.method ?? '')) {
      res.writeHead(405, { Allow: allowed.join(', '), 'X-Content-Type-Options': 'nosniff' }).end();
      return;
    }
    void handle(req, res);
  });
  // Longer than the proxy in front keeps an idle connection (Caddy: 2 minutes), so that this side
  // never hangs up while a request is on its way.
  server.keepAliveTimeout = 150_000;
  // Next answers these itself, so the headers must be clean before it sees them.
  server.prependListener('upgrade', cleanHeaders);
  server.listen({ port, host }, () =>
    process.stdout.write(`Web app ready on http://localhost:${port}\n`),
  );
}
