import { z } from 'zod';

/**
 * Runs before anything else in the browser. Both lines keep the Content Security Policy strict.
 *
 * Zod would test whether it may build code from text, which the policy refuses and reports.
 */
z.config({ jitless: true });

/** Radix dialogs stop the page behind from scrolling with a style tag. This name gives it our nonce. */
Object.assign(globalThis, {
  __webpack_nonce__: document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce,
});
