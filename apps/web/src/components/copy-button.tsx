'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useAnnounce } from './announcer';
import { Button } from './ui/button';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const announce = useAnnounce();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      announce('Copied.');
    } catch {
      announce("Your browser didn't allow copying. Select the text and copy it by hand.");
    }
  };

  const Icon = copied ? Check : Copy;
  return (
    <Button look="quiet" onClick={copy}>
      <Icon aria-hidden="true" className="size-4" />
      {label}
    </Button>
  );
}
