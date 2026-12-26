/**
 * The values of all movement that is made in code. Those with a twin in CSS have the same value in
 * `app/globals.css`, and `lib/motion.test.ts` compares them.
 */
export const duration = { fast: 150, normal: 220, slow: 380 } as const;

export const ease = {
  /** Fast away, slow into place. */
  glide: [0.22, 1, 0.36, 1],
  /** A little past its place, for small things only. */
  settle: [0.34, 1.4, 0.64, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export const inCss = (curve: readonly number[]) => `cubic-bezier(${curve.join(', ')})`;

/** How long a button is held until it counts, and how much faster it empties when let go. */
export const hold = { time: 900, backwards: 3 } as const;

/**
 * How long a button shows that it works, at least, and then its check. A quick answer would only
 * make it flicker. A refusal never waits.
 */
export const answer = { working: 700, done: 2_400 } as const;

/** In pixels. */
export const gesture = {
  /** Less than this is a click with an unsteady hand. */
  start: 8,
  /** From here on, letting go opens the actions of a row. */
  open: 48,
  /** The farthest that a button follows the mouse. */
  pull: 6,
} as const;

/** Between two parts that arrive one after the other. */
export const stagger = 40;

const calm = '(prefers-reduced-motion: reduce)';
/** Whether this person asked their system for less motion. Asked at the moment something would move. */
export const isCalm = () => typeof matchMedia === 'function' && matchMedia(calm).matches;
