import { useEffect, useRef, useState } from 'react';

/** Longer than a double click, in milliseconds. */
const rest = 600;

/**
 * For a button whose next press would mean something else, because it moves a record one step on.
 * After a step, and while the new one has only just appeared, it takes no press. When the step took
 * the button away, focus goes to its section instead of getting lost.
 */
export function useOneStep(state: string) {
  const section = useRef<HTMLElement>(null);
  const pressed = useRef({ at: -rest, from: '' });
  const [seen, setSeen] = useState(state);
  const resting = seen !== state;

  useEffect(() => {
    if (!resting) return;
    if (pressed.current.from && document.activeElement === document.body)
      section.current?.focus({ preventScroll: true });
    pressed.current.from = '';
    const timer = setTimeout(() => setSeen(state), rest);
    return () => clearTimeout(timer);
  }, [resting, state]);

  return {
    section,
    resting,
    step(run: () => void) {
      const now = performance.now();
      // The page may not have drawn the first press yet when the second one comes.
      if (resting || now - pressed.current.at < rest) return;
      pressed.current = { at: now, from: state };
      run();
    },
  };
}
