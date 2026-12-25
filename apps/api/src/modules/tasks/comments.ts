import type { BodyOf, Comment, comments, QueryOf, ResponseOf } from '@sentineldesk/contracts';
import { conflict, notAllowed, notFound, stale } from '../../core/errors';
import { toPage } from '../../core/paging';
import { placeOf, toPlace } from '../../core/place';
import { notify } from '../notifications/notify';
import { type Context, openTask, requireActive } from '../projects/access';
import * as repo from './repository';
import type { CommentRow } from './repository';

const presentComment = (c: Context, comment: CommentRow): Comment => ({
  id: comment.id,
  author: { id: comment.authorId, name: comment.author.user.name },
  body: comment.deletedAt ? null : comment.body,
  createdAt: comment.createdAt.toISOString(),
  edited: comment.editedAt !== null,
  mine: comment.authorId === c.membership.id,
  version: comment.version,
});

/** Recorded on the task, so its history finds it. Never with the text. */
const auditComment = (c: Context, action: string, { id, taskId }: CommentRow) =>
  c.audit({ action, recordType: 'task', recordId: taskId, changes: { commentId: id } });

export async function listComments(
  c: Context,
  taskId: string,
  { cursor, limit }: QueryOf<typeof comments.list>,
): Promise<ResponseOf<typeof comments.list>> {
  await openTask(c, taskId, { permission: 'task.read' });
  const rows = await repo.listComments(
    c.tenant,
    c.organization.id,
    taskId,
    toPlace(cursor),
    limit + 1,
  );
  const { page, next } = toPage(rows, limit, (row) => placeOf(row.createdAt, row.id));
  return { comments: page.map((row) => presentComment(c, row)), next };
}

export async function addComment(
  c: Context,
  taskId: string,
  { body }: BodyOf<typeof comments.add>,
): Promise<Comment> {
  const { task } = await openTask(c, taskId, { permission: 'comment.write', lock: true });
  requireActive(task.project);
  const comment = await repo.createComment(c.tenant, {
    organizationId: c.organization.id,
    taskId,
    authorId: c.membership.id,
    body,
  });
  await auditComment(c, 'comment.added', comment);
  await notify(c, task.ownerId, 'comment', { taskId });
  return presentComment(c, comment);
}

/** The lock on the task also covers its comments, so the comment is read again after it. */
async function openOwnComment(c: Context, id: string): Promise<CommentRow> {
  const found = await repo.findComment(c.tenant, c.organization.id, id);
  if (!found) throw notFound();
  const { task } = await openTask(c, found.taskId, { permission: 'comment.write', lock: true });
  if (found.authorId !== c.membership.id)
    throw notAllowed('Only the person who wrote a comment can change it.');
  requireActive(task.project);
  return (await repo.findComment(c.tenant, c.organization.id, id))!;
}

export async function editComment(
  c: Context,
  id: string,
  { body, version }: BodyOf<typeof comments.edit>,
): Promise<Comment> {
  const comment = await openOwnComment(c, id);
  if (comment.deletedAt) throw conflict('COMMENT_DELETED', 'This comment was deleted.');
  if (comment.version !== version) throw stale();
  if (comment.body === body) return presentComment(c, comment);

  const after = await repo.updateComment(c.tenant, c.organization.id, id, {
    body,
    editedAt: new Date(),
  });
  await auditComment(c, 'comment.edited', comment);
  return presentComment(c, after);
}

export async function deleteComment(c: Context, id: string): Promise<void> {
  const comment = await openOwnComment(c, id);
  if (comment.deletedAt) return;
  await repo.updateComment(c.tenant, c.organization.id, id, { body: '', deletedAt: new Date() });
  await auditComment(c, 'comment.deleted', comment);
}
