'use client';

import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { ApiFailure } from '@/lib/api';
import { Button } from './ui/button';
import { Modal, ModalActions, type FocusTarget } from './ui/modal';
import { Problem } from './ui/notice';

interface Props<Result> {
  title: string;
  children: ReactNode;
  action: string;
  look?: 'main' | 'firm';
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
      <div className="grid gap-2 text-soft wrap-anywhere">{children}</div>
      <Problem>{error?.message}</Problem>
      <ModalActions>
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        {instead ?? (
          <Button look={look} busy={isPending} onClick={() => mutate()}>
            {action}
          </Button>
        )}
      </ModalActions>
    </Modal>
  );
}
