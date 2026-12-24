import type { ReactNode, SubmitEventHandler } from 'react';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';

interface Props {
  onSubmit: SubmitEventHandler<HTMLFormElement>;
  action: string;
  pending: boolean;
  problem?: ReactNode;
  children: ReactNode;
}

/** `method="post"` keeps a password out of the address if someone submits before scripts load. */
export function DoorForm({ onSubmit, action, pending, problem, children }: Props) {
  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-5">
      {children}
      <Problem>{problem}</Problem>
      <Button type="submit" busy={pending}>
        {action}
      </Button>
    </form>
  );
}
