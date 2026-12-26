# ASVS 5.0, levels 1 and 2

What the app does about each of the 253 requirements of the [OWASP ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/), written down on 25 December 2026. It was filled in by the same assistant that wrote the code, not by an independent person.

"Test" names a test that passes. "Read" means that the code was read for it. "Seen" means that it was tried in the server setup of `deployment.md` on a developer's computer.

| Result | Requirements |
|---|---|
| Passed | 155 |
| Partly | 8 |
| Not passed | 4 |
| Not checked | 1 |
| Not applicable | 85 |

"Partly" and "Not passed" both mean that the requirement is not met.


## Open points
| Requirement | Result | Why |
|---|---|---|
| V6.5.5 | Not passed | A code from an authenticator app is accepted one step early or late, so up to 90 seconds instead of 30 (D22). Each code still works once. Links from emails last 10 minutes |
| V11.2.2 | Partly | `SECRET_KEY` can be replaced while people work, and what it encrypted is encrypted again (`cli/keys.test.ts`). Seals carry a number for their format. A password hash from before the cost was raised is renewed at the next sign-in (`sign-in.test.ts`, "renews a password hash"). Another algorithm for secrets or password hashes needs a new release |
| V12.2.2 | Not passed | The trial used a certificate of its own. A public one needs a domain name. Caddy then gets it by itself |
| V12.3.3 | Partly | Caddy, the web app and the API talk without TLS, but only inside one server on 127.0.0.1 |
| V13.2.1 | Partly | The API has its own database user, but with a password that does not change by itself. The web app does not identify itself to the API, which trusts only the person's session |
| V13.2.4 | Partly | The app itself connects only to the addresses in its settings. The firewall of the server must enforce it, which depends on the hosting (`deployment.md`) |
| V13.2.5 | Partly | The app itself connects only to the addresses in its settings. The firewall of the server must enforce it, which depends on the hosting (`deployment.md`) |
| V13.3.1 | Not passed | Secrets are in a file on the server. A vault depends on the hosting |
| V14.3.1 | Partly | Signing out clears the data in every tab. When a session ends while someone is typing, the page stays behind a dialog so that the text is not lost (D71) |
| V15.2.1 | Partly | Scanned on 25 December 2026 with `pnpm audit` and Grype: the packages, the API, web and migration images and PostgreSQL have no known hole, after the repairs that `deploy/Dockerfile` adds. Caddy 2.11.9 itself still has 19 entries, 8 of them high and none critical, that only a newer Caddy repairs. Whether they can be used against this setup was not examined |
| V16.2.2 | Not checked | All times are in UTC. Whether the clock is synchronized depends on the server (`deployment.md`) |
| V16.4.2 | Partly | Audit and security events are sealed, and the API cannot change them. The output of the containers is an ordinary file on the server |
| V16.4.3 | Not passed | Logs stay on the server until a logging driver sends them away, which depends on the hosting |

## V1 Encoding and sanitization

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V1.1.1 | 2 | Passed | Read: the server decodes the address and JSON once; the contracts check the result afterwards (`core/app.ts`) |
| V1.1.2 | 2 | Passed | Read: React and `res.json` encode everything they show or send; the code has no `innerHTML` and no `dangerouslySetInnerHTML` |
| V1.2.1 | 1 | Passed | Read: React and `res.json` encode everything they show or send; the code has no `innerHTML` and no `dangerouslySetInnerHTML` |
| V1.2.2 | 1 | Passed | Read: a link to evidence must start with `https://`, without a password in it (`contracts/findings.ts`). Test: `web/src/lib/api.test.ts`, "an address that is not a slug" |
| V1.2.3 | 1 | Passed | Read: React and `res.json` encode everything they show or send; the code has no `innerHTML` and no `dangerouslySetInnerHTML` |
| V1.2.4 | 1 | Passed | Read: only Prisma and tagged SQL with parameters; no `Unsafe` call |
| V1.2.5 | 1 | Passed | Read: no `child_process`, `eval` or `new Function` in the apps |
| V1.2.9 | 2 | Passed | Read: no regular expression is built from input |
| V1.3.2 | 1 | Passed | Read: no `child_process`, `eval` or `new Function` in the apps |
| V1.3.3 | 2 | Passed | Read: the wildcards of a search are escaped (`core/search.ts`) |
| V1.3.6 | 2 | Passed | Read: the server never opens an address that a person typed |
| V1.3.11 | 2 | Passed | Read: Nodemailer builds the mails, and names with control characters are refused (`contracts/common.ts`). Test: `review.test.ts`, "names" |
| V1.5.2 | 2 | Passed | Read: only JSON, checked by strict Zod contracts |

Not applicable, no LDAP, XPath, LaTeX, XML, JNDI, memcache, templates, uploaded pictures or formatted text: V1.2.6, V1.2.7, V1.2.8, V1.3.1, V1.3.4, V1.3.5, V1.3.7, V1.3.8, V1.3.9, V1.5.1.

Not applicable, JavaScript has no format strings of this kind and manages memory by itself: V1.3.10, V1.4.1, V1.4.2, V1.4.3.


## V2 Validation and business logic

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V2.1.1 | 1 | Passed | `packages/contracts`, `architecture.md` |
| V2.1.2 | 2 | Passed | `product-spec.md`, rules R1 to R11 |
| V2.1.3 | 2 | Passed | `architecture.md`, "Rate limits"; D29, D50 |
| V2.2.1 | 1 | Passed | Test: "refuses fields it does not know" in the tests of `auth` and `me`. The API checks everything; the pages check only for comfort |
| V2.2.2 | 1 | Passed | Test: "refuses fields it does not know" in the tests of `auth` and `me`. The API checks everything; the pages check only for comfort |
| V2.2.3 | 2 | Passed | Test: `rules.test.ts` (links, `findings`); composite foreign keys |
| V2.3.1 | 1 | Passed | Test: `rules.test.ts`, `permissions.test.ts` (`findings`) |
| V2.3.2 | 2 | Passed | Test: "429" cases in `sign-in`, `password-reset`, `email-proof`, `me`, `review`, `change-account` and `problems.test.ts` |
| V2.3.3 | 2 | Passed | Read: every change runs in one transaction with its audit event (`core/app.ts`) |
| V2.3.4 | 2 | Passed | Test: "when requests race" in the `auth` tests; rows are locked before a change |
| V2.4.1 | 2 | Passed | Test: "429" cases in `sign-in`, `password-reset`, `email-proof`, `me`, `review`, `change-account` and `problems.test.ts` |


## V3 Web frontend

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V3.2.1 | 1 | Passed | Seen in the server setup on 25 December 2026: pages, scripts, pictures, the API, errors and refusals carry a Content Security Policy with `frame-ancestors 'none'`, `nosniff` and `no-referrer` |
| V3.2.2 | 1 | Passed | Read: React and `res.json` encode everything they show or send; the code has no `innerHTML` and no `dangerouslySetInnerHTML` |
| V3.3.1 | 1 | Passed | Test: `sign-in.test.ts`, "sets a cookie that scripts and other sites cannot use"; `headers.test.ts` |
| V3.3.2 | 2 | Passed | Test: `sign-in.test.ts`, "sets a cookie that scripts and other sites cannot use"; `headers.test.ts` |
| V3.3.3 | 2 | Passed | Test: `sign-in.test.ts`, "sets a cookie that scripts and other sites cannot use"; `headers.test.ts` |
| V3.3.4 | 2 | Passed | Test: `sign-in.test.ts`, "sets a cookie that scripts and other sites cannot use"; `headers.test.ts` |
| V3.4.1 | 1 | Passed | Seen in the server setup on 25 December 2026: one year, with subdomains, on every HTTPS answer |
| V3.4.2 | 1 | Passed | Seen in the server setup on 25 December 2026: no CORS header, also not for a foreign origin |
| V3.4.3 | 2 | Passed | Seen in the server setup on 25 December 2026: pages, scripts, pictures, the API, errors and refusals carry a Content Security Policy with `frame-ancestors 'none'`, `nosniff` and `no-referrer` |
| V3.4.4 | 2 | Passed | Seen in the server setup on 25 December 2026: pages, scripts, pictures, the API, errors and refusals carry a Content Security Policy with `frame-ancestors 'none'`, `nosniff` and `no-referrer` |
| V3.4.5 | 2 | Passed | Seen in the server setup on 25 December 2026: pages, scripts, pictures, the API, errors and refusals carry a Content Security Policy with `frame-ancestors 'none'`, `nosniff` and `no-referrer` |
| V3.4.6 | 2 | Passed | Seen in the server setup on 25 December 2026: pages, scripts, pictures, the API, errors and refusals carry a Content Security Policy with `frame-ancestors 'none'`, `nosniff` and `no-referrer` |
| V3.5.1 | 1 | Passed | Read: `checkOrigin` in `core/app.ts`: own origin, own header and JSON. No CORS permission is ever sent |
| V3.5.2 | 1 | Passed | Read: `checkOrigin` in `core/app.ts`: own origin, own header and JSON. No CORS permission is ever sent |
| V3.5.3 | 1 | Passed | Read: only POST, PATCH and DELETE change data |
| V3.7.1 | 2 | Passed | Read: no plugins or outdated browser technology |
| V3.7.2 | 2 | Passed | Test: `kept-place.test.ts`, "only pages of the app are kept, so nothing leads elsewhere" |

Not applicable, there is one application, on a host name of its own (`deployment.md`): V3.5.4.

Not applicable, the pages take no messages from other windows. `BroadcastChannel` works only inside one origin: V3.5.5.


## V4 API and web service

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V4.1.1 | 1 | Passed | Seen in the server setup on 25 December 2026: the right type everywhere, with `charset=utf-8` for text, scripts and SVG |
| V4.1.2 | 2 | Passed | Seen in the server setup on 25 December 2026: pages are sent on to HTTPS; the API answers 403 without HTTPS |
| V4.1.3 | 2 | Passed | Seen in the server setup on 25 December 2026: made-up `X-Forwarded-For` and `X-Real-IP` were ignored, and the real address was saved. Test: `web/src/server.test.ts`; `e2e/journey.spec.ts` |
| V4.2.1 | 2 | Passed | Seen, and test: `e2e/wire.spec.ts` for the web app and the API. Twelve requests with an unclear end, also through Caddy on 25 December 2026: nobody else got the answer to a hidden request |

Not applicable, no GraphQL and no WebSocket: V4.3.1, V4.3.2, V4.4.1, V4.4.2, V4.4.3, V4.4.4.


## V5 File handling

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V5.4.2 | 2 | Passed | Test: `export.test.ts`, "comes as a download that nothing keeps": the name is made of the organization's address and a day |

Not applicable, the app takes no files. Evidence is a link or a note: V5.1.1, V5.2.1, V5.2.2, V5.2.3, V5.3.1, V5.3.2, V5.4.1, V5.4.3.


## V6 Authentication

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V6.1.1 | 1 | Passed | `architecture.md`, "Passwords and email links" and "Rate limits" |
| V6.1.2 | 2 | Passed | `architecture.md`, "Passwords and email links" and "Rate limits" |
| V6.1.3 | 2 | Passed | `architecture.md`, "Passwords and email links" and "Rate limits" |
| V6.2.1 | 1 | Passed | Test: `passwords.test.ts`, "checks the length" (12 to 128) |
| V6.2.2 | 1 | Passed | Test: `me.test.ts`, "needs the current password and a good new one" |
| V6.2.3 | 1 | Passed | Test: `me.test.ts`, "needs the current password and a good new one" |
| V6.2.4 | 1 | Passed | Test: `passwords.test.ts`, "has at least the 3000 most common passwords of 12 characters or more" |
| V6.2.5 | 1 | Passed | Read: `assertGoodPassword` asks for no kinds of characters, and nothing makes a password expire |
| V6.2.6 | 1 | Passed | Read: `password-input.tsx` hides the text and names the field for password managers; pasting is not blocked |
| V6.2.7 | 1 | Passed | Read: `password-input.tsx` hides the text and names the field for password managers; pasting is not blocked |
| V6.2.8 | 1 | Passed | Test: `passwords.test.ts`, "accepts only the exact password" |
| V6.2.9 | 2 | Passed | Test: `passwords.test.ts`, "checks the length" |
| V6.2.10 | 2 | Passed | Read: `assertGoodPassword` asks for no kinds of characters, and nothing makes a password expire |
| V6.2.11 | 2 | Passed | Test: `passwords.test.ts` (product, person and organization) |
| V6.2.12 | 2 | Passed | Read: 14,348 passwords from a public list of leaked ones are refused. It is not a list of every leaked password |
| V6.3.1 | 1 | Passed | Test: `sign-in.test.ts`, "sign-in limits"; `review.test.ts`, "guessing passwords" |
| V6.3.2 | 1 | Passed | Seen in the server setup on 25 December 2026: a new installation has no account, and sample data refuses to load in production |
| V6.3.3 | 2 | Passed | Test: `sign-in.test.ts`, "is not finished by the password alone"; `email-proof.test.ts` |
| V6.3.4 | 2 | Passed | Test: `sign-in.test.ts`, "is not finished by the password alone"; `email-proof.test.ts` |
| V6.4.1 | 1 | Passed | Test: `email-proof.test.ts` and `password-reset.test.ts`: random, once, 10 minutes. There are no initial passwords |
| V6.4.2 | 1 | Passed | Read: there are none |
| V6.4.3 | 2 | Passed | Test: `password-reset.test.ts`, "keeps the second factor" |
| V6.4.4 | 2 | Passed | Read: a recovery code, or `account:remove-app` after a person was identified (`deployment.md`). Adding an app again needs the password and the email link |
| V6.5.1 | 2 | Passed | Test: `second-factor.test.ts`, "accepts each code once" and "works once, however it is typed" |
| V6.5.2 | 2 | Passed | Read: recovery codes come from `node:crypto` and are kept as Argon2id hashes. Test: "is stored only as a hash" |
| V6.5.3 | 2 | Passed | Read: recovery codes come from `node:crypto` and are kept as Argon2id hashes. Test: "is stored only as a hash" |
| V6.5.4 | 2 | Passed | Read: recovery codes come from `node:crypto` and are kept as Argon2id hashes. Test: "is stored only as a hash" |
| V6.5.5 | 2 | Not passed | A code from an authenticator app is accepted one step early or late, so up to 90 seconds instead of 30 (D22). Each code still works once. Links from emails last 10 minutes |
| V6.6.2 | 2 | Passed | Test: `email-proof.test.ts`, "belongs to one account" and "is not a password reset link, and the other way around" |

Not applicable, no codes by phone, SMS or email: V6.6.1, V6.6.3.

Not applicable, no other identity provider: V6.8.1, V6.8.2, V6.8.3, V6.8.4.


## V7 Session management

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V7.1.1 | 2 | Passed | `architecture.md`, "Sessions and cookies" |
| V7.1.2 | 2 | Passed | `architecture.md`, "Sessions and cookies" |
| V7.2.1 | 1 | Passed | Read: 256 random bits, checked in the database on every request (`core/sessions.ts`) |
| V7.2.2 | 1 | Passed | Read: 256 random bits, checked in the database on every request (`core/sessions.ts`) |
| V7.2.3 | 1 | Passed | Read: 256 random bits, checked in the database on every request (`core/sessions.ts`) |
| V7.2.4 | 1 | Passed | Test: `sign-in.test.ts`, "ends the session the browser already had"; `second-factor.test.ts`, "issues a new session" |
| V7.3.1 | 2 | Passed | Test: `sign-in.test.ts`, "ends after an hour without use, or when its total time is over" |
| V7.3.2 | 2 | Passed | Test: `sign-in.test.ts`, "ends after an hour without use, or when its total time is over" |
| V7.4.1 | 1 | Passed | Test: `sign-in.test.ts`, "ends at sign-out" |
| V7.4.2 | 1 | Passed | Test: `sign-in.test.ts`, "ends when the account is suspended, and stays ended" |
| V7.4.3 | 2 | Passed | Test: `me.test.ts`, "ends other sessions, renews this one"; `change-account.test.ts` |
| V7.4.4 | 2 | Passed | Seen: "Sign out" is on every page behind the sign-in, on a computer and on a phone |
| V7.4.5 | 2 | Passed | Read: an admin can end the sessions of a member (`organizations/service.ts`) |
| V7.5.1 | 2 | Passed | Test: `change-account.test.ts`, "needs the password, a code" |
| V7.5.2 | 2 | Passed | Read: `endMySessions` asks for the password again (`me/service.ts`). Test: `me.test.ts`, "ends the chosen ones, and never another person’s" |
| V7.6.2 | 2 | Passed | Read: a session starts only by signing in |

Not applicable, no other identity provider: V7.1.3, V7.6.1.


## V8 Authorization

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V8.1.1 | 1 | Passed | `permissions.md` |
| V8.1.2 | 2 | Passed | `permissions.md` |
| V8.2.1 | 1 | Passed | Test: `isolation.test.ts` calls every route with another organization's ids; `permissions.test.ts` for each role |
| V8.2.2 | 1 | Passed | Test: `isolation.test.ts` calls every route with another organization's ids; `permissions.test.ts` for each role |
| V8.2.3 | 2 | Passed | Test: `findings.test.ts`, "hides evidence from other members" |
| V8.3.1 | 1 | Passed | Read: all rules are in the API; buttons are only hidden |
| V8.4.1 | 2 | Passed | Test: `isolation.test.ts`; row-level security and composite foreign keys |


## V9 Self-contained tokens

Not applicable, sessions are random numbers looked up in the database, not signed tokens: V9.1.1, V9.1.2, V9.1.3, V9.2.1, V9.2.2, V9.2.3, V9.2.4.


## V10 OAuth and OIDC

Not applicable, no OAuth or OpenID Connect: V10.1.1, V10.1.2, V10.2.1, V10.2.2, V10.3.1, V10.3.2, V10.3.3, V10.3.4, V10.4.1, V10.4.2, V10.4.3, V10.4.4, V10.4.5, V10.4.6, V10.4.7, V10.4.8, V10.4.9, V10.4.10, V10.4.11, V10.5.1, V10.5.2, V10.5.3, V10.5.4, V10.5.5, V10.6.1, V10.6.2, V10.7.1, V10.7.2, V10.7.3.


## V11 Cryptography

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V11.1.1 | 2 | Passed | `security-records.md`, "Keys": who has each key, and its life from making to destruction after NIST SP 800-57 |
| V11.1.2 | 2 | Passed | `security-records.md`, "Keys" |
| V11.2.1 | 2 | Passed | Read: `node:crypto`, `@node-rs/argon2` and `otpauth`; nothing home-made |
| V11.2.2 | 2 | Partly | `SECRET_KEY` can be replaced while people work, and what it encrypted is encrypted again (`cli/keys.test.ts`). Seals carry a number for their format. A password hash from before the cost was raised is renewed at the next sign-in (`sign-in.test.ts`, "renews a password hash"). Another algorithm for secrets or password hashes needs a new release |
| V11.2.3 | 2 | Passed | Read: AES-256-GCM with a random nonce, tied to one person (`core/crypto.ts`) |
| V11.3.1 | 1 | Passed | Read: AES-256-GCM with a random nonce, tied to one person (`core/crypto.ts`) |
| V11.3.2 | 1 | Passed | Read: AES-256-GCM with a random nonce, tied to one person (`core/crypto.ts`) |
| V11.3.3 | 2 | Passed | Read: AES-256-GCM with a random nonce, tied to one person (`core/crypto.ts`) |
| V11.4.1 | 1 | Passed | Read: SHA-256 and HMAC-SHA-256. HMAC-SHA-1 only for authenticator codes, because the apps need it |
| V11.4.2 | 2 | Passed | Test: `passwords.test.ts`, "uses Argon2id with 19 MiB, 2 passes and 1 lane" |
| V11.4.3 | 2 | Passed | Read: SHA-256 for tokens, HMAC-SHA-256 for seals |
| V11.5.1 | 2 | Passed | Read: all secrets come from `node:crypto` or `openssl rand`; `Math.random` is not used |
| V11.6.1 | 2 | Passed | Read: all secrets come from `node:crypto` or `openssl rand`; `Math.random` is not used |

Not applicable, no key is made from a password: V11.4.4.


## V12 Secure communication

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V12.1.1 | 1 | Passed | Seen in the server setup on 25 December 2026: TLS 1.2 and 1.3 accepted, 1.0 and 1.1 refused |
| V12.1.2 | 2 | Passed | Seen in the server setup on 25 December 2026: AES-GCM is chosen; CBC and ciphers without forward secrecy are refused |
| V12.2.1 | 1 | Passed | Seen in the server setup on 25 December 2026: only ports 80 and 443 can be reached from outside, and port 80 gives no content |
| V12.2.2 | 1 | Not passed | The trial used a certificate of its own. A public one needs a domain name. Caddy then gets it by itself |
| V12.3.1 | 2 | Passed | Test: `review.test.ts`, "refuses settings that would send data unencrypted" |
| V12.3.2 | 2 | Passed | Read: mail needs TLS and a valid certificate; a database elsewhere needs `verify-full` |
| V12.3.3 | 2 | Partly | Caddy, the web app and the API talk without TLS, but only inside one server on 127.0.0.1 |

Not applicable, no client certificates: V12.1.3.

Not applicable, no TLS between internal services: V12.3.4.


## V13 Configuration

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V13.1.1 | 2 | Passed | `security-records.md`, "Connections" |
| V13.2.1 | 2 | Partly | The API has its own database user, but with a password that does not change by itself. The web app does not identify itself to the API, which trusts only the person's session |
| V13.2.2 | 2 | Passed | Seen in the server setup on 25 December 2026: the API's database user is no superuser and could not change audit events; the containers have a read-only disk, no extra rights, and the app runs as an ordinary user |
| V13.2.3 | 2 | Passed | Seen in the server setup on 25 December 2026: `init.sh` makes random passwords; there are no default ones |
| V13.2.4 | 2 | Partly | The app itself connects only to the addresses in its settings. The firewall of the server must enforce it, which depends on the hosting (`deployment.md`) |
| V13.2.5 | 2 | Partly | The app itself connects only to the addresses in its settings. The firewall of the server must enforce it, which depends on the hosting (`deployment.md`) |
| V13.3.1 | 2 | Not passed | Secrets are in a file on the server. A vault depends on the hosting |
| V13.3.2 | 2 | Passed | Seen in the server setup on 25 December 2026: the settings file can be read only by its owner; the API gets no owner password and the web app no secret |
| V13.4.1 | 1 | Passed | Seen in the server setup on 25 December 2026: no `.git` in the three images, and `/.git/config` answers 404 |
| V13.4.2 | 2 | Passed | Seen in the server setup on 25 December 2026: `NODE_ENV=production`; errors show only a general sentence |
| V13.4.3 | 2 | Passed | Seen in the server setup on 25 December 2026: `/_next`, `/brand` and `/api` answer 404 |
| V13.4.4 | 2 | Passed | Seen in the server setup on 25 December 2026: `TRACE` answers 405 |
| V13.4.5 | 2 | Passed | Seen in the server setup on 25 December 2026: `/metrics` and `/api/v1/docs` answer 404; the admin port of Caddy is off |


## V14 Data protection

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V14.1.1 | 2 | Passed | `security-records.md`, "Data" |
| V14.1.2 | 2 | Passed | `security-records.md`, "Data" |
| V14.2.1 | 1 | Passed | Test: `password-reset.test.ts`, "emails a link with the token after the #"; `link-token.test.tsx` |
| V14.2.2 | 2 | Passed | Seen in the server setup on 25 December 2026: `no-store` on pages and the API |
| V14.2.3 | 2 | Passed | Read: nothing is loaded from or sent to another site |
| V14.2.4 | 2 | Passed | Encryption, access, logging and how long each kind is kept are as documented (`security-records.md`). Test: `remove-old.test.ts` |
| V14.3.1 | 1 | Partly | Signing out clears the data in every tab. When a session ends while someone is typing, the page stays behind a dialog so that the text is not lost (D71) |
| V14.3.2 | 2 | Passed | Seen in the server setup on 25 December 2026: `no-store` on pages and the API |
| V14.3.3 | 2 | Passed | Test: `door.test.tsx` and `e2e/people.spec.ts`: a waiting invitation is in an `HttpOnly` cookie for 30 minutes, which works only together with a session of the invited person. The tab keeps the wanted page and a note with a time |


## V15 Secure coding and architecture

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V15.1.1 | 1 | Passed | `security-records.md`, "Updates" and "Work that takes long" |
| V15.1.2 | 2 | Passed | Seen in the server setup on 25 December 2026: `pnpm sbom` lists 649 packages, all from the npm registry with a hash in `pnpm-lock.yaml` |
| V15.1.3 | 2 | Passed | `security-records.md`, "Updates" and "Work that takes long" |
| V15.2.1 | 1 | Partly | Scanned on 25 December 2026 with `pnpm audit` and Grype: the packages, the API, web and migration images and PostgreSQL have no known hole, after the repairs that `deploy/Dockerfile` adds. Caddy 2.11.9 itself still has 19 entries, 8 of them high and none critical, that only a newer Caddy repairs. Whether they can be used against this setup was not examined |
| V15.2.2 | 2 | Passed | Test: `review.test.ts`, "one person cannot keep everyone else waiting" |
| V15.2.3 | 2 | Passed | Seen in the server setup on 25 December 2026: the three images have no tests, sample data or package manager |
| V15.3.1 | 1 | Passed | Read: every answer passes a strict contract; an extra field is an error (`core/app.ts`) |
| V15.3.3 | 2 | Passed | Test: "refuses fields it does not know" |
| V15.3.4 | 2 | Passed | Seen in the server setup on 25 December 2026: made-up `X-Forwarded-For` and `X-Real-IP` were ignored, and the real address was saved. Test: `web/src/server.test.ts`; `e2e/journey.spec.ts` |
| V15.3.5 | 2 | Passed | Read: TypeScript strict and Zod at the border |
| V15.3.6 | 2 | Passed | Read: every object with names from outside in the API, the contracts, the database package and the web app. Test: `pollution.test.ts`, `use-api-form.test.tsx`, `tasks.test.tsx`, "names that every object has" |
| V15.3.7 | 2 | Passed | Read: a repeated parameter becomes a list, which the contracts refuse |

Not applicable, the API calls no web address: V15.3.2.


## V16 Security logging and error handling

| Requirement | Level | Result | Evidence |
|---|---|---|---|
| V16.1.1 | 2 | Passed | `security-records.md`, "Logs" |
| V16.2.1 | 2 | Passed | Read: JSON with time, request id, person, organization, route and result (`core/app.ts`) |
| V16.2.2 | 2 | Not checked | All times are in UTC. `deploy/init.sh` warns when the clock of the server is not synchronized. To be checked on the real server |
| V16.2.3 | 2 | Passed | `security-records.md`, "Logs" |
| V16.2.4 | 2 | Passed | Read: JSON with time, request id, person, organization, route and result (`core/app.ts`) |
| V16.2.5 | 2 | Passed | Test: "keeps passwords and emails out of the logs" and others like it |
| V16.3.1 | 2 | Passed | Read: successes and failures are saved as security events. Test: `sign-in.test.ts`, "records the accepted password, but no sign-in yet" |
| V16.3.2 | 2 | Passed | Read: every refused request is logged with its code, every unexpected error with its place |
| V16.3.3 | 2 | Passed | Read: every refused request is logged with its code, every unexpected error with its place |
| V16.3.4 | 2 | Passed | Read: every refused request is logged with its code, every unexpected error with its place |
| V16.4.1 | 2 | Passed | Read: JSON with time, request id, person, organization, route and result (`core/app.ts`) |
| V16.4.2 | 2 | Partly | Audit and security events are sealed, and the API cannot change them. The output of the containers is an ordinary file on the server |
| V16.4.3 | 2 | Not passed | Logs stay on the server until a logging driver sends them away, which depends on the hosting |
| V16.5.1 | 2 | Passed | Read: an unexpected error gives a general sentence and a request id |
| V16.5.2 | 2 | Passed | Test: `privacy.test.ts`, "logs that an email failed without saying to whom"; `review.test.ts`, "may close its connections without stopping the API" |
| V16.5.3 | 2 | Passed | Read: a failed request undoes its transaction, and a route without an access rule stops the start |


## V17 WebRTC

Not applicable, no WebRTC: V17.1.1, V17.2.1, V17.2.2, V17.2.3, V17.2.4, V17.3.1, V17.3.2.
