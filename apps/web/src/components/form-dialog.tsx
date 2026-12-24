'use client';

import type { ReactNode, SubmitEventHandler } from 'react';
import { Button } from './ui/button';
import { Modal, ModalActions, type FocusTarget } from './ui/modal';
import { Problem } from './ui/notice';

interface Props {
  title: string;
  action: string;
  pending: boolean;
  problem?: string;
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  onClose: () => void;
  opener: FocusTarget;
  children: ReactNode;
}

/** A dialog with fields to fill in. */
export function FormDialog({
  title,
  action,
  pending,
  problem,
  onSubmit,
  onClose,
  opener,
  children,
}: Props) {
  return (
    <Modal title={title} opener={opener} onClose={onClose}>
      <form method="post" noValidate onSubmit={onSubmit} className="grid gap-4">
        {children}
        <Problem>{problem}</Problem>
        <ModalActions>
          <Button look="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={pending}>
            {action}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}
