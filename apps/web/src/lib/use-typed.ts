import { useEffect, useState } from 'react';

/** The text of a field that filters a list. It waits for a short pause in the typing. */
export function useTyped(value: string, onPause: (text: string) => void) {
  const [text, setText] = useState(value);
  // The address can also change without typing, such as when the filters are cleared.
  const [latest, setLatest] = useState(value);
  if (value !== latest) {
    setLatest(value);
    if (value !== text.trim()) setText(value);
  }

  const wanted = text.trim();
  useEffect(() => {
    if (wanted === value) return;
    const timer = setTimeout(() => onPause(wanted), 300);
    return () => clearTimeout(timer);
  });
  return [text, setText] as const;
}
