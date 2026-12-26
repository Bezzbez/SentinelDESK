let byKey = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => (byKey = true), { capture: true });
  document.addEventListener('pointerdown', () => (byKey = false), { capture: true });
}

/** Whoever works by keyboard opens things again and again, so for them they are there at once. */
export const lastInputWasKey = () => byKey;
