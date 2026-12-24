import type { ApiFailure } from '@/lib/api';
import { LoadProblem } from './load-problem';
import { Loading } from './loading';
import { Modal, type FocusTarget } from './ui/modal';

interface Props {
  title: string;
  failure: ApiFailure | null;
  retry: () => void;
  onClose: () => void;
  opener: FocusTarget;
}

/** Stands in for a form until the lists it chooses from are there. */
export function LoadingDialog({ title, failure, retry, onClose, opener }: Props) {
  return (
    <Modal title={title} onClose={onClose} opener={opener}>
      {failure ? <LoadProblem failure={failure} retry={retry} /> : <Loading what="Loading" />}
    </Modal>
  );
}
