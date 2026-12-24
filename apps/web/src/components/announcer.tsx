'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const Announce = createContext<(text: string) => void>(() => undefined);

/** Says that something worked, on screen and to screen readers. */
export const useAnnounce = () => useContext(Announce);

export function Announcer({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const announce = useMemo(() => (text: string) => setMessage({ text }), []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <Announce value={announce}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex justify-center md:bottom-8"
      >
        {message && (
          <p className="animate-rise rounded-lg bg-ink px-5 py-3 font-semibold text-bg">
            {message.text}
          </p>
        )}
      </div>
    </Announce>
  );
}
