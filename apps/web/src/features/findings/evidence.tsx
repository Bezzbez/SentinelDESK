'use client';

import { findings, type Evidence as Piece, type FindingDetails } from '@sentineldesk/contracts';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Moment } from '@/components/moment';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormDialog } from '@/components/form-dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { useCloseGap } from '@/lib/use-close-gap';
import { useApiForm } from '@/lib/use-api-form';
import { useFindingForm } from '@/queries/findings';

/**
 * Opens outside the app. The other page learns nothing about where the click came from, and it
 * cannot reach back. The address is shown, so that nobody has to trust the label.
 */
export function EvidenceLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center pointer-fine:min-h-6 gap-1.5 font-medium text-blue wrap-anywhere hover:underline"
    >
      <span className="line-clamp-2">{url}</span>
      <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Links and notes about where the proof is kept. Files are never stored here. */
export function Evidence({ finding }: { finding: FindingDetails }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Piece>();
  const opener = useRef<HTMLElement>(null);
  const announce = useAnnounce();
  const { params, onFailure } = useFindingForm(finding);
  const { evidence } = finding;
  const list = useRef<HTMLUListElement>(null);
  useCloseGap(list, evidence?.map(({ id }) => id) ?? []);

  return (
    <section aria-labelledby="evidence" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="evidence" className="text-xl">
          Evidence
        </h2>
        {finding.may.addEvidence && (
          <Button
            look="quiet"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setAdding(true);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add evidence
          </Button>
        )}
      </div>
      {evidence === null ? (
        <p className="text-soft">
          Only people who take part in the assessment, the owner, and managers can see it.
        </p>
      ) : evidence.length ? (
        <ul ref={list} className="rounded-xl border border-line bg-panel">
          {evidence.map((piece) => (
            <li
              key={piece.id}
              className="flex items-start gap-4 px-5 py-3.5 not-first:border-t not-first:border-line"
            >
              <div className="min-w-0 flex-1 leading-snug wrap-anywhere">
                <p className="font-medium">{piece.label}</p>
                {piece.url && <EvidenceLink url={piece.url} />}
                {piece.note && <p className="whitespace-pre-line">{piece.note}</p>}
                <p className="mt-0.5 text-sm text-soft">
                  {piece.addedBy.name}, <Moment at={piece.at} />
                </p>
              </div>
              {piece.removable && (
                <Button
                  look="plain"
                  className="px-2.5"
                  aria-label={`Remove ${piece.label}`}
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setRemoving(piece);
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-soft">Nothing yet. Add a link, or a note that says where it is kept.</p>
      )}
      {adding && (
        <EvidenceDialog finding={finding} opener={opener} onClose={() => setAdding(false)} />
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this evidence?"
          action="Remove it"
          held
          send={() => call(findings.removeEvidence, { params: { ...params, id: removing.id } })}
          onDone={() => {
            onFailure();
            announce('Evidence removed.');
          }}
          onFailure={onFailure}
          onClose={() => setRemoving(undefined)}
          opener={opener}
        >
          <p className="font-medium text-ink">{removing.label}</p>
          <p>The history keeps that it was here, but not what it said.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}

function EvidenceDialog({ finding, opener, onClose }: Props) {
  const announce = useAnnounce();
  const { params, put, onFailure } = useFindingForm(finding);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: findings.addEvidence.body,
    defaultValues: { label: '', url: null, note: '' },
    send: (body) => call(findings.addEvidence, { params, body }),
    onDone: (saved) => {
      put(saved);
      announce('Evidence added.');
      onClose();
    },
    onFailure,
  });
  return (
    <FormDialog
      title="Add evidence"
      action="Add the evidence"
      pending={pending}
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      opener={opener}
    >
      <Field label="What it shows" error={errors.label?.message}>
        {(control) => <Input {...control} {...form.register('label')} autoComplete="off" />}
      </Field>
      <Field label="Link" hint="It has to start with https://." error={errors.url?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('url', { setValueAs: (url: string | null) => url?.trim() || null })}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
          />
        )}
      </Field>
      <Field
        label="Note"
        hint="Without a link, say where it is kept. Never write passwords or customer data here."
        error={errors.note?.message}
      >
        {(control) => <Textarea {...control} {...form.register('note')} />}
      </Field>
    </FormDialog>
  );
}
