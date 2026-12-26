'use client';

import { AlertDialog, Dialog } from 'radix-ui';
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
    'top-1/2 grid gap-4 p-6 max-h-[calc(100dvh-2rem)] max-w-lg -translate-y-1/2 overflow-y-auto',
  hanging:
    'top-4 flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col gap-3 p-4 sm:top-[10vh] sm:max-h-[80vh] sm:gap-4 sm:p-6',
};

/**
 * Shown while it is rendered. Escape, a click outside and the cancel button close it. Once
 * something is typed, a click outside does nothing and Escape asks first.
 */
export function Modal({ title, children, onClose, opener, hanging }: Props) {
  const content = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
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
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-bg/80" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          onInteractOutside={(event) => {
            if (unsaved()) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (!unsaved()) return;
            event.preventDefault();
            setAsking(true);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const back = opener.current?.isConnected
              ? opener.current
              : document.querySelector('h1');
            back?.focus();
          }}
          className={cn(
            'lit fixed inset-x-4 z-30 mx-auto rounded-xl',
            !atOnce && 'animate-open',
            placeStyle[hanging ? 'hanging' : 'middle'],
          )}
        >
          <Dialog.Title className="text-xl">{title}</Dialog.Title>
          {children}
          {asking && <AskFirst onStay={() => setAsking(false)} onLeave={onClose} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AskFirst({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onStay()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-bg/80" />
        <AlertDialog.Content className="lit animate-open fixed inset-x-4 top-1/2 z-50 mx-auto grid max-w-sm -translate-y-1/2 gap-3 rounded-xl p-6">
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

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex flex-wrap justify-end gap-3">{children}</div>;
}
