'use client';

import { Dialog } from 'radix-ui';
import type { ReactNode, RefObject } from 'react';

export type FocusTarget = RefObject<HTMLElement | null>;

interface Props {
  title: string;
  children: ReactNode;
  onClose: () => void;
  /** The control that opened the dialog. Focus goes back there. */
  opener: FocusTarget;
}

/** Shown while it is rendered. Escape, a click outside and the cancel button close it. */
export function Modal({ title, children, onClose, opener }: Props) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-bg/80" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const back = opener.current?.isConnected
              ? opener.current
              : document.querySelector('h1');
            back?.focus();
          }}
          className="lit animate-rise fixed inset-x-4 top-1/2 z-30 mx-auto grid max-h-[calc(100dvh-2rem)] max-w-lg -translate-y-1/2 gap-4 overflow-y-auto rounded-xl p-6"
        >
          <Dialog.Title className="text-xl">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex flex-wrap justify-end gap-3">{children}</div>;
}
