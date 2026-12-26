'use client';

import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { ApiFailure } from '@/lib/api';
import { HoldButton } from './hold-button';
import { Button } from './ui/button';
import { Modal, ModalActions, ModalFields, type FocusTarget } from './ui/modal';
import { Problem } from './ui/notice';

interface Props<Result> {
  title: string;
  children: ReactNode;
  action: string;
  look?: 'main' | 'firm';
  /** Takes away access, or deletes something for good: the button has to be held. */
  held?: boolean;
  /** What to do first, when the page already knows that this would be refused. */
  instead?: ReactNode;
  send: () => Promise<Result>;
  onDone: (result: Result) => void;
  onFailure?: (failure: ApiFailure) => void;
  onClose: () => void;
  opener: FocusTarget;
}

/** Asks before something happens. Cancel comes first, so it is what Enter would press. */
export function ConfirmDialog<Result>({
  title,
  children,
  action,
  look = 'firm',
  held,
  instead,
  send,
  onDone,
  onFailure,
  onClose,
  opener,
}: Props<Result>) {
  const { mutate, isPending, error } = useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      onDone(result);
      onClose();
    },
    onError: onFailure,
  });
  return (
    <Modal title={title} onClose={onClose} opener={opener}>
      <ModalFields>
        <div className="grid gap-2 text-soft wrap-anywhere">{children}</div>
        {held && !instead && (
          <p className="text-sm text-soft">Keep the button pressed until it is full.</p>
        )}
      </ModalFields>
      <Problem>{error?.message}</Problem>
      <ModalActions>
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        {instead ??
          (held ? (
            <HoldButton busy={isPending} onHeld={mutate}>
              {action}
            </HoldButton>
          ) : (
            <Button look={look} busy={isPending} onClick={() => mutate()}>
              {action}
            </Button>
          ))}
      </ModalActions>
    </Modal>
  );
}
