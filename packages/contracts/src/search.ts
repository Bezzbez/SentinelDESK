import { z } from 'zod';
import { AccountStatus, Id, longText, Role, Slug } from './common';
import { endpoint } from './endpoint';
import { Assessment, Finding, System } from './findings';
import { Project, Task } from './work';

/** `more`: others match too. How many is not said. */
const group = <T extends z.ZodType>(item: T) =>
  z.strictObject({ items: z.array(item), more: z.boolean() });

/** At most 5 of each kind, and only what the reader can open. Whatever else matches is not hinted at. */
export const Found = z.strictObject({
  /** The one with the number that was typed comes first, then open ones before closed ones. */
  findings: group(
    Finding.pick({
      number: true,
      title: true,
      severity: true,
      status: true,
      awaitsConfirmation: true,
    }),
  ),
  tasks: group(Task.pick({ id: true, title: true, status: true, project: true })),
  projects: group(Project.pick({ slug: true, name: true, status: true })),
  assessments: group(Assessment.pick({ id: true, name: true, status: true })),
  /** Always empty for members, who have no list of systems. */
  systems: group(System.pick({ id: true, name: true, kind: true, environment: true })),
  /** `status` only for those who may know who is suspended. */
  people: group(
    z.strictObject({ id: Id, name: z.string(), role: Role, status: AccountStatus.optional() }),
  ),
});
export type Found = z.infer<typeof Found>;

export const mostSearchText = 120;
/** How long the interface waits after a key, in milliseconds. The API's limit counts on it. */
export const searchPause = 250;

export const search = {
  everything: endpoint({
    method: 'GET',
    path: '/orgs/:org/search',
    params: z.strictObject({ org: Slug }),
    query: z.strictObject({
      /** Every word must be in the title or the name. A number such as SD-4821 finds a finding. */
      text: longText(mostSearchText).pipe(z.string().min(1, 'Type something to look for.')),
    }),
    response: Found,
  }),
};
