'use client';

import { AlertDialog, Dialog } from 'radix-ui';
import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '@/lib/cn';
import { lastInputWasKey } from '@/lib/by-key';
import { hasUnsaved } from '@/lib/unsaved';
import { Button } from './button';

export type FocusTarget = RefObject<HTMLElement | null>;

interface Props {
  title: string;
  children: ReactNode;
  onClose: () => void;
  /** The control that opened the dialog. Focus goes back there. */
  opener: FocusTarget;
  /** Hangs from the top, for content that grows and shrinks. Only its last part scrolls. */
  hanging?: boolean;
}

const placeStyle = {
  middle:
    'top-1/2 flex max-h-[calc(100dvh-2rem)] max-w-lg -translate-y-1/2 flex-col gap-4 overflow-y-auto p-6',
  hanging:
    'top-4 flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col gap-3 p-4 sm:top-[10vh] sm:max-h-[80vh] sm:gap-4 sm:p-6',
};

/** Closes the dialog around it, and asks first when typed text would be lost. */
const CloseModal = createContext<() => void>(() => {});

/**
 * Shown while it is rendered. Escape, a click outside and the cancel button close it. Once
 * something is typed, a click outside does nothing, and Escape and the cancel button ask first.
 */
export function Modal({ title, children, onClose, opener, hanging }: Props) {
  const content = useRef<HTMLDivElement>(null);
  /** Where the person was when Escape asked whether to close. */
  const [asking, setAsking] = useState<Element | null>(null);
  // The search opens with a shortcut, many times a day.
  const [atOnce] = useState(() => hanging && lastInputWasKey());
  useLayoutEffect(() => {
    const from = opener.current?.getBoundingClientRect();
    const box = content.current;
    if (!from?.width || !box) return;
    const { left, top } = box.getBoundingClientRect();
    box.style.transformOrigin = `${from.x + from.width / 2 - left}px ${from.y + from.height / 2 - top}px`;
  }, [opener]);
  const unsaved = () => Boolean(content.current && hasUnsaved(content.current));
  const close = () => (unsaved() ? setAsking(document.activeElement) : onClose());
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-bg/80" />
        {/* Measured by `cramped:`. It lets clicks through to what is behind it. */}
        <div className="pointer-events-none fixed inset-0 z-30 [container:dialog/size]">
          <Dialog.Content
            ref={content}
            aria-describedby={undefined}
            onInteractOutside={(event) => {
              if (unsaved()) event.preventDefault();
            }}
            onEscapeKeyDown={(event) => {
              if (!unsaved()) return;
              event.preventDefault();
              // For a moment after the question appears, Escape still arrives here. It means the same.
              setAsking(asking ? null : document.activeElement);
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const back = opener.current?.isConnected
                ? opener.current
                : document.querySelector('h1');
              back?.focus();
            }}
            className={cn(
              'lit fixed inset-x-4 mx-auto rounded-xl',
              !atOnce && 'animate-open',
              placeStyle[hanging ? 'hanging' : 'middle'],
            )}
          >
            <Dialog.Title className="text-xl">{title}</Dialog.Title>
            <CloseModal value={close}>{children}</CloseModal>
            {asking && <AskFirst from={asking} onStay={() => setAsking(null)} onLeave={onClose} />}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface AskFirstProps {
  /** The focus goes back there. A field still knows where its cursor was. */
  from: Element;
  onStay: () => void;
  onLeave: () => void;
}

function AskFirst({ from, onStay, onLeave }: AskFirstProps) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onStay()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-bg/80" />
        <AlertDialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (from instanceof HTMLElement) from.focus();
          }}
          className="lit animate-open fixed inset-x-4 top-1/2 z-50 mx-auto grid max-h-[calc(100dvh-2rem)] max-w-sm -translate-y-1/2 gap-3 overflow-y-auto rounded-xl p-6"
        >
          <AlertDialog.Title className="text-xl">Close without saving?</AlertDialog.Title>
          <AlertDialog.Description className="text-soft">
            What you filled in will be lost.
          </AlertDialog.Description>
          <ModalActions>
            <AlertDialog.Cancel asChild>
              <Button look="quiet">Go on writing</Button>
            </AlertDialog.Cancel>
            <Button look="firm" onClick={onLeave}>
              Close without saving
            </Button>
          </ModalActions>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/**
 * What scrolls when a dialog is longer than the screen. Its title and `ModalActions` stay in view,
 * and a fading edge shows that there is more. In a tight place the whole dialog scrolls instead.
 */
export function ModalFields({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ above: false, below: false });
  const look = () => {
    const { scrollTop, scrollHeight, clientHeight } = box.current!;
    const above = scrollTop > 1;
    const below = scrollTop + clientHeight < scrollHeight - 1;
    setMore((was) => (was.above === above && was.below === below ? was : { above, below }));
  };
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(look);
    // The place, and what is in it.
    watcher.observe(box.current!);
    watcher.observe(box.current!.firstElementChild!);
    return () => watcher.disconnect();
  }, []);
  const edge =
    'pointer-events-none absolute inset-x-0 h-8 from-panel to-transparent opacity-0 transition-opacity duration-fast data-more:opacity-100 cramped:hidden';
  return (
    // As wide as the dialog, so that the focus ring of a field is not cut off.
    <div className="relative -mx-6 -my-1 flex min-h-0 flex-col cramped:shrink-0">
      <div
        ref={box}
        onScroll={look}
        className="min-h-0 scroll-py-10 overflow-y-auto overscroll-contain px-6 py-1 cramped:overflow-visible"
      >
        <div className="grid gap-4">{children}</div>
      </div>
      <div
        data-more={more.above || undefined}
        className={cn(edge, 'top-0 border-t border-line bg-linear-to-b')}
      />
      <div
        data-more={more.below || undefined}
        className={cn(edge, 'bottom-0 border-b border-line bg-linear-to-t')}
      />
    </div>
  );
}

export function CancelButton() {
  const close = use(CloseModal);
  return (
    <Button look="quiet" onClick={close}>
      Cancel
    </Button>
  );
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex shrink-0 flex-wrap justify-end gap-3">{children}</div>;
}
