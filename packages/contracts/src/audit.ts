import { z } from 'zod';
import { Day, Id, Next, Paging, Slug } from './common';
import { endpoint } from './endpoint';
import { FindingNumber, HistoryEvent } from './work';

/** What an event is about. Comments count as part of their task. */
export const RecordKind = z.enum([
  'organization',
  'member',
  'invitation',
  'team',
  'project',
  'task',
  'system',
  'assessment',
  'finding',
]);
export type RecordKind = z.infer<typeof RecordKind>;

/** `changes` and `reason` are empty when the reader cannot open the record. */
export const AuditEvent = HistoryEvent.extend({
  record: z.strictObject({
    /** Not RecordKind: rows are kept for ever, so later or older kinds may appear. */
    kind: z.string(),
    id: Id,
    /** Today's name. Null when the reader cannot open it now, or it is gone. */
    name: z.string().nullable(),
    /** For a project, and for a task the project it is in. Null when the reader cannot open it. */
    project: z.strictObject({ slug: Slug, name: z.string() }).nullable(),
    /** For a finding: its number, which its page has in the address. */
    number: FindingNumber.nullable(),
  }),
});
export type AuditEvent = z.infer<typeof AuditEvent>;

export const audit = {
  /**
   * Newest first. Admins see everything, managers the events of the projects they can see, and
   * members their own. A filter only narrows that, and gives no hint about what is hidden.
   */
  list: endpoint({
    method: 'GET',
    path: '/orgs/:org/audit',
    params: z.strictObject({ org: Slug }),
    query: z
      .strictObject({
        /** A member's id, or "me". */
        actor: z.union([z.literal('me'), Id]).optional(),
        kind: RecordKind.optional(),
        /** The project and the tasks in it. */
        project: Slug.optional(),
        /** One record. */
        record: Id.optional(),
        /** Whole days in the organization's time zone. Both are included. */
        from: Day.optional(),
        to: Day.optional(),
        ...Paging,
      })
      .refine(({ from, to }) => !from || !to || from <= to, {
        path: ['to'],
        message: 'The last day must not be before the first day.',
      }),
    response: z.strictObject({ events: z.array(AuditEvent), next: Next }),
  }),
};
