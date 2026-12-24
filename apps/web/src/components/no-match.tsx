import { Button } from './ui/button';

interface Props {
  title: string;
  advice: string;
  action: string;
  onClear: () => void;
}

/** When a search or filter leaves nothing. */
export function NoMatch({ title, advice, action, onClear }: Props) {
  return (
    <div className="grid justify-items-center gap-3 px-4 pb-10 text-center">
      <div aria-hidden="true" className="empty-art size-56" />
      <h2 className="text-xl">{title}</h2>
      <p className="text-soft">{advice}</p>
      <Button look="quiet" onClick={onClear}>
        {action}
      </Button>
    </div>
  );
}
