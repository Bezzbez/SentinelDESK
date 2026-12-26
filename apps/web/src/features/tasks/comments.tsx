'use client';

import { comments, type Comment } from '@sentineldesk/contracts';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Moment } from '@/components/moment';
import { useAnnounce } from '@/components/announcer';
import { Avatar } from '@/components/avatar';
import { ChangedMeanwhile } from '@/components/changed-meanwhile';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { useAllPages } from '@/lib/use-all-pages';
import { useApiForm } from '@/lib/use-api-form';
import { draftAt, draftPlace, dropDraft, keepDraft, onDropped, type Draft } from '@/lib/drafts';
import { useOrganization } from '@/lib/organization';
import { commentsQuery, putComment } from '@/queries/tasks';

interface Props {
  taskId: string;
  /** False once the project has ended. */
  open: boolean;
}

export function Comments({ taskId, open }: Props) {
  const { slug: org } = useOrganization();
  const query = useInfiniteQuery(commentsQuery(org, taskId));
  // The newest ones come last, and those are the ones people look for.
  useAllPages(query);
  const { data, error, isError, hasNextPage, refetch, fetchNextPage } = query;

  return (
    <section aria-labelledby="comments" className="grid content-start gap-4">
      <h2 id="comments" className="text-xl">
        Comments
      </h2>
      {data ? (
        <>
          {data.length ? (
            <ul className="grid gap-3">
              {data.map((comment) => (
                <CommentRow key={comment.id} taskId={taskId} comment={comment} open={open} />
              ))}
            </ul>
          ) : (
            <p className="text-soft">
              {open ? 'No comments yet. Ask a question or say how it is going.' : 'No comments.'}
            </p>
          )}
          {hasNextPage && !isError && <p className="text-soft">Loading the newer comments.</p>}
          {hasNextPage && isError && (
            <div className="grid justify-items-start gap-3">
              <Problem>{error.message}</Problem>
              <Button look="quiet" onClick={() => void fetchNextPage()}>
                Load the newer comments
              </Button>
            </div>
          )}
        </>
      ) : isError ? (
        <LoadProblem failure={error} retry={refetch} />
      ) : (
        <Loading what="Loading comments" className="py-6" />
      )}
      {open && <NewComment taskId={taskId} />}
    </section>
  );
}

type Start = Omit<Draft, 'text'>;
const nothingSaved: Start = { saved: '', version: 0 };
const draftHint = 'You typed this before. Nobody else can see it yet.';

/** Keeps what is typed until it is sent or given up, also while the person is on another page. */
function useDraft(
  { setValue }: Pick<UseFormReturn<{ body: string }, unknown, { body: string }>, 'setValue'>,
  place: string,
  start: Start,
  onDrop: () => void,
) {
  const [before, setBefore] = useState(() => draftAt(place)?.text);
  useEffect(() => {
    if (before !== undefined) setValue('body', before, { shouldDirty: true });
  }, [before, setValue]);
  const drop = useEffectEvent(() => {
    setBefore(undefined);
    onDrop();
  });
  useEffect(() => onDropped(place, () => drop()), [place]);
  return {
    restored: before !== undefined,
    onChange: (event: { target: { value: string } }) =>
      keepDraft(place, { ...start, text: event.target.value }),
  };
}

function NewComment({ taskId }: { taskId: string }) {
  const { slug: org, membershipId } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const place = draftPlace(membershipId, taskId);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: comments.add.body,
    defaultValues: { body: '' },
    send: (body) => call(comments.add, { params: { org, id: taskId }, body }),
    onDone: (added, { body }) => {
      putComment(client, org, taskId, added);
      dropDraft(place, body);
      announce('Comment added.');
    },
  });
  const { restored, onChange } = useDraft(form, place, nothingSaved, () => form.reset());
  return (
    <form method="post" noValidate onSubmit={submit} className="grid gap-3">
      <Field label="New comment" hint={restored && draftHint} error={errors.body?.message}>
        {(control) => <Textarea {...control} {...form.register('body', { onChange })} />}
      </Field>
      <Problem>{problem}</Problem>
      <Button type="submit" look="quiet" busy={pending} className="justify-self-start">
        Add the comment
      </Button>
    </form>
  );
}

function CommentRow({ taskId, comment, open }: Props & { comment: Comment }) {
  const { slug: org, membershipId } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const place = draftPlace(membershipId, taskId, comment.id);
  const [doing, setDoing] = useState<'edit' | 'delete' | undefined>(() =>
    open && draftAt(place) ? 'edit' : undefined,
  );
  const opener = useRef<HTMLElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const { author, body, createdAt, edited, mine } = comment;
  useEffect(() => {
    // Deleted in another tab: there is nothing left to change.
    if (body === null) dropDraft(place);
  }, [body, place]);

  // The edit button is away while the form is open, so it gets its focus back after it returns.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !doing) editButton.current?.focus();
    wasEditing.current = doing === 'edit';
  }, [doing]);

  return (
    <li className="flex gap-3 rounded-xl border border-line bg-panel p-4">
      <Avatar name={author.name} />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="leading-snug wrap-anywhere">
          <span className="font-medium">{author.name}</span>
          {mine && <span className="text-soft"> (you)</span>}
          <span className="block text-sm text-soft">
            <Moment at={createdAt} />
            {edited && body !== null && ', edited'}
          </span>
        </p>
        {body === null ? (
          <p className="text-soft italic">This comment was deleted.</p>
        ) : doing === 'edit' ? (
          <EditComment
            taskId={taskId}
            comment={comment}
            body={body}
            place={place}
            onClose={() => setDoing(undefined)}
          />
        ) : (
          <p className="wrap-anywhere whitespace-pre-line">{body}</p>
        )}
        {mine && open && body !== null && doing !== 'edit' && (
          <div className="-mb-2 -ml-3 flex gap-1">
            <Button
              ref={editButton}
              look="plain"
              aria-label="Edit your comment"
              onClick={() => setDoing('edit')}
            >
              Edit
            </Button>
            <Button
              look="plain"
              aria-label="Delete your comment"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setDoing('delete');
              }}
            >
              Delete
            </Button>
          </div>
        )}
      </div>
      {doing === 'delete' && (
        <ConfirmDialog
          title="Delete your comment?"
          action="Delete the comment"
          send={() => call(comments.remove, { params: { org, id: comment.id } })}
          onDone={() => {
            putComment(client, org, taskId, { ...comment, body: null });
            announce('Comment deleted.');
          }}
          onFailure={() => void client.invalidateQueries(commentsQuery(org, taskId))}
          onClose={() => setDoing(undefined)}
          opener={opener}
        >
          <p>Its text is gone for good. Others still see that there was a comment from you.</p>
        </ConfirmDialog>
      )}
    </li>
  );
}

interface EditProps {
  taskId: string;
  comment: Comment;
  body: string;
  place: string;
  onClose: () => void;
}

function EditComment({ taskId, comment, body, place, onClose }: EditProps) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  // A draft goes on from what was saved when it began. A change since then is a clash, not lost.
  const [start] = useState<Start>(
    () => draftAt(place) ?? { saved: body, version: comment.version },
  );
  const { form, errors, problem, theirs, pending, submit } = useApiForm({
    schema: comments.add.body,
    defaultValues: { body: start.saved },
    version: start.version,
    send: (changed, version) =>
      call(comments.edit, {
        params: { org, id: comment.id },
        body: { ...changed, version },
      }),
    onDone: (saved, { body }) => {
      putComment(client, org, taskId, saved);
      announce('Comment saved.');
      dropDraft(place, body);
    },
    // Only the author can get here, so a clash means the same person in another tab.
    newest: async () => {
      await client.refetchQueries(commentsQuery(org, taskId));
      const pages = client.getQueryData(commentsQuery(org, taskId).queryKey)?.pages ?? [];
      const now = pages.flatMap((page) => page.comments).find(({ id }) => id === comment.id);
      return { values: { body: now?.body ?? '' }, version: now?.version ?? comment.version };
    },
  });
  const { restored, onChange } = useDraft(form, place, start, onClose);
  const cancel = () => {
    dropDraft(place);
    // A refusal means that the list is out of date. Until now it kept the typed text on screen.
    if (problem) void client.invalidateQueries(commentsQuery(org, taskId));
  };
  return (
    <form method="post" noValidate onSubmit={submit} className="grid gap-3">
      <Field label="Your comment" hint={restored && draftHint} error={errors.body?.message}>
        {(control) => (
          // Only after a press on "Edit". On arrival the page itself has the focus.
          <Textarea {...control} {...form.register('body', { onChange })} autoFocus={!restored} />
        )}
      </Field>
      <Problem>{problem}</Problem>
      <ChangedMeanwhile changes={[['Comment', theirs.body]]} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={pending}>
          Save the comment
        </Button>
        <Button look="quiet" onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
