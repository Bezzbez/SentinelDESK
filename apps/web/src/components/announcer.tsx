'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { NoConnection } from './no-connection';

const Announce = createContext<(text: string) => void>(() => undefined);

/** Says that something worked, on screen and to screen readers. */
export const useAnnounce = () => useContext(Announce);

interface Message {
  id: number;
  text: string;
}

const stays = 7000;
/** Behind the newest one, smaller and higher. Older ones make room at once. */
const place = ['', '-translate-y-2.5 scale-95 opacity-70', '-translate-y-5 scale-90 opacity-40'];

export function Announcer({ children }: { children: ReactNode }) {
  /** The newest first. */
  const [messages, setMessages] = useState<Message[]>([]);
  const last = useRef(0);
  const announce = useMemo(
    () => (text: string) => {
      const id = ++last.current;
      setMessages((others) => [{ id, text }, ...others].slice(0, place.length));
    },
    [],
  );
  const drop = useCallback(
    (id: number) => setMessages((all) => all.filter((message) => message.id !== id)),
    [],
  );

  return (
    <Announce value={announce}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-24 z-40 grid gap-3 tight:bottom-18 md:bottom-8 print:hidden">
        <div role="status" className="grid items-end justify-items-center">
          {messages.map((message, index) => (
            <Toast key={message.id} message={message} index={index} onOver={drop} />
          ))}
        </div>
        <NoConnection />
      </div>
    </Announce>
  );
}

interface ToastProps {
  message: Message;
  index: number;
  onOver: (id: number) => void;
}

/** A transition and no animation, so that the next message can push it back at any moment. */
function Toast({ message: { id, text }, index, onOver }: ToastProps) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const timers = [setTimeout(() => setLeaving(true), stays), setTimeout(onOver, stays + 200, id)];
    return () => timers.forEach(clearTimeout);
  }, [id, onOver]);
  return (
    <p
      className={cn(
        'col-start-1 row-start-1 rounded-lg bg-ink px-5 py-3 font-semibold text-bg transition-[translate,scale,opacity] duration-normal ease-glide starting:translate-y-3 starting:opacity-0',
        place[index],
        leaving && 'opacity-0',
      )}
      // The newest lies on top.
      style={{ zIndex: -index }}
    >
      {text}
    </p>
  );
}
