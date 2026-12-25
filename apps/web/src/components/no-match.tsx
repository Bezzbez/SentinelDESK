import { Empty } from './empty';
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
    <Empty
      title={title}
      action={
        <Button
          look="quiet"
          onClick={() => {
            onClear();
            // This button goes away with its message.
            document.querySelector('h1')?.focus();
          }}
        >
          {action}
        </Button>
      }
    >
      {advice}
    </Empty>
  );
}
