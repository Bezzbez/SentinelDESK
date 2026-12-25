import { problems } from '@sentineldesk/contracts';
import { call } from './api';

const known = new Set(
  'o account platform projects tasks findings map assessments report systems people teams audit settings notifications sign-in code setup confirm new-email invitation reset forgot-password'.split(
    ' ',
  ),
);

/** "/o/halden/tasks/123" becomes "/o/:/tasks/:". */
export const plainPage = (path: string) =>
  path
    .split('/')
    .map((part, index) => (index === 0 || part === '' || known.has(part) ? part : ':'))
    .join('/')
    .slice(0, 100);

/** Where in our own scripts it happened. The first line of a stack holds the message: left out. */
export const placesIn = (stack = '') =>
  [...stack.matchAll(/https?:\/\/[^/\s)]+(\/[\w./-]+:\d+:\d+)/g)]
    .map(([, place]) => place!)
    .filter((place) => place.length <= 200)
    .slice(0, 8);

/** Tells our own API that a page broke, without anything that a person wrote. */
export function reportProblem(error: Error) {
  const kind = /^\w{1,60}$/.test(error.name) ? error.name : 'Error';
  const body = { kind, page: plainPage(window.location.pathname), at: placesIn(error.stack) };
  // The person already sees that something is wrong. A second problem would not help them.
  void call(problems.report, { body }).catch(() => undefined);
}
