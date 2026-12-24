'use client';

import { Download } from 'lucide-react';
import { useEffect, useId, useState, type SubmitEvent } from 'react';
import { CopyButton } from './copy-button';
import { Button } from './ui/button';
import { FieldError } from './ui/field';

interface Props {
  codes: string[];
  action: string;
  onSaved: () => void;
}

const fileText = (codes: string[]) =>
  [
    'SentinelDesk recovery codes',
    'Each code works once, in place of a code from your authenticator app.',
    '',
    ...codes,
    '',
  ].join('\r\n');

function download(codes: string[]) {
  const url = URL.createObjectURL(new Blob([fileText(codes)], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sentineldesk-recovery-codes.txt';
  link.click();
  URL.revokeObjectURL(url);
}

/** Shows new recovery codes once. Going on needs a confirmation that they are saved. */
export function RecoveryCodes({ codes, action, onSaved }: Props) {
  const id = useId();
  const [saved, setSaved] = useState(false);
  const [reminded, setReminded] = useState(false);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const finish = (event: SubmitEvent) => {
    event.preventDefault();
    if (saved) onSaved();
    else setReminded(true);
  };

  return (
    <form onSubmit={finish} className="grid gap-5">
      <p className="text-soft">
        If you lose your phone, one of these codes lets you in. Each works once. This is the only
        time they are shown.
      </p>
      <ul className="lit grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl px-5 py-4 font-medium tracking-wider tabular-nums">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <CopyButton text={codes.join('\n')} label="Copy the codes" />
        <Button look="quiet" onClick={() => download(codes)}>
          <Download aria-hidden="true" className="size-4" />
          Download as a file
        </Button>
      </div>
      <div className="grid gap-1">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={saved}
            aria-describedby={id}
            aria-invalid={reminded && !saved}
            onChange={(event) => setSaved(event.target.checked)}
            className="size-5 shrink-0 accent-blue"
          />
          I saved these codes in a safe place
        </label>
        <FieldError id={id}>
          {reminded && !saved ? 'Save the codes first, then tick this box.' : undefined}
        </FieldError>
      </div>
      <Button type="submit">{action}</Button>
    </form>
  );
}
