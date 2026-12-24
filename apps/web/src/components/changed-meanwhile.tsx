interface Props {
  /** What each field holds now, with its label. Undefined for fields nobody else changed. */
  changes: [label: string, now: string | null | undefined][];
}

/** After two people edited the same thing: what the other one saved. */
export function ChangedMeanwhile({ changes }: Props) {
  const made = changes.filter(([, now]) => now !== undefined);
  if (!made.length) return null;
  return (
    <dl className="grid gap-2 rounded-lg border border-line bg-navy px-3.5 py-3 text-sm">
      {made.map(([label, now]) => (
        <div key={label}>
          <dt className="text-soft">{label}, as someone else saved it</dt>
          <dd className="max-h-40 overflow-y-auto font-medium wrap-anywhere whitespace-pre-line">
            {now || 'Empty'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
