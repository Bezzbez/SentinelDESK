'use client';

import {
  Day,
  findings,
  Priority,
  Slug,
  Title,
  type Severity,
  type FindingDetails,
  type Project,
} from '@sentineldesk/contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { useAnnounce } from '@/components/announcer';
import { Choice, Choices } from '@/components/choice';
import { LoadProblem } from '@/components/load-problem';
import { Loading } from '@/components/loading';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import {
  CancelButton,
  Modal,
  ModalActions,
  ModalFields,
  type FocusTarget,
} from '@/components/ui/modal';
import { Problem } from '@/components/ui/notice';
import { call } from '@/lib/api';
import { dayText } from '@/lib/days';
import { useAllPages } from '@/lib/use-all-pages';
import { useApiForm } from '@/lib/use-api-form';
import { count, priorityName, sd } from '@/lib/words';
import { projectQuery, projectsQuery } from '@/queries/work';
import { useOrganization } from '@/lib/organization';
import { useTodayQuery } from '@/queries/organization';
import { tasksQuery } from '@/queries/tasks';
import { useFindingForm } from '@/queries/findings';

interface Props {
  finding: FindingDetails;
  opener: FocusTarget;
  onClose: () => void;
}
type How = 'new' | 'existing' | 'none';

/** Chooses the task that fixes a finding: a new one, one that exists, or a different one. */
export function PlanDialog(props: Props) {
  const { slug: org } = useOrganization();
  const { finding, onClose, opener } = props;
  const projects = useInfiniteQuery(projectsQuery(org, 'active'));
  useAllPages(projects);
  const { today, ...organization } = useTodayQuery();
  const [how, setHow] = useState<How>(finding.planned ? 'existing' : 'new');
  const [chosen, setChosen] = useState(finding.task?.project.slug);
  // The buttons stay in view below the fields, so they are outside of the form.
  const formId = useId();
  const [form, setForm] = useState<FormState>({ busy: false });

  const title = finding.planned ? 'Change the plan' : `Plan the fix of ${sd(finding.number)}`;
  const waiting = !projects.data || projects.hasNextPage || !today;
  const failure = waiting ? (projects.error ?? organization.error) : null;
  if (waiting || !projects.data.length)
    return (
      <Modal title={title} onClose={onClose} opener={opener}>
        {failure ? (
          <LoadProblem
            failure={failure}
            retry={() => {
              if (projects.isError) void projects.refetch();
              if (organization.error) void organization.refetch();
            }}
          />
        ) : waiting ? (
          <Loading what="Loading" />
        ) : (
          <p className="text-soft">
            There is no active project that you can see. Create one first, then plan the fix in it.
          </p>
        )}
      </Modal>
    );
  const project = projects.data.find(({ slug }) => slug === chosen)?.slug ?? projects.data[0]!.slug;
  const inProject = {
    ...props,
    formId,
    onForm: setForm,
    project,
    projects: projects.data,
    onProject: setChosen,
  };
  const action = how === 'none' ? 'Take it out' : finding.planned ? 'Move the fix' : 'Plan the fix';

  return (
    <Modal title={title} onClose={onClose} opener={opener}>
      <ModalFields>
        {finding.planned ? (
          // R10: an open critical finding always has a task.
          finding.severity !== 'critical' && (
            <Choices legend="What should change?">
              <Choice
                name="how"
                title="Move it to another task"
                checked={how === 'existing'}
                onChange={() => setHow('existing')}
              />
              <Choice
                name="how"
                title="Take it out of its task"
                about="It shows as “No task yet” until someone plans it again."
                checked={how === 'none'}
                onChange={() => setHow('none')}
              />
            </Choices>
          )
        ) : (
          <Choices legend="Which task fixes it?">
            <Choice
              name="how"
              title="A new task"
              checked={how === 'new'}
              onChange={() => setHow('new')}
            />
            <Choice
              name="how"
              title="A task that exists"
              about="One task can fix several findings."
              checked={how === 'existing'}
              onChange={() => setHow('existing')}
            />
          </Choices>
        )}
        {how === 'new' ? (
          <NewTask today={today} {...inProject} />
        ) : (
          <OtherTask key={how} unlink={how === 'none'} {...inProject} />
        )}
      </ModalFields>
      <Problem>{form.problem}</Problem>
      <ModalActions>
        <CancelButton />
        <Button type="submit" form={formId} busy={form.busy}>
          {action}
        </Button>
      </ModalActions>
    </Modal>
  );
}

/** What the buttons below the form need to know about it. */
interface FormState {
  busy: boolean;
  problem?: string;
}

interface InProject extends Props {
  formId: string;
  onForm: (state: FormState) => void;
  project: string;
  projects: Project[];
  onProject: (slug: string) => void;
}

function useFormState(onForm: InProject['onForm'], busy: boolean, problem?: string) {
  useEffect(() => onForm({ busy, problem }), [onForm, busy, problem]);
}

function ProjectField({
  project,
  projects,
  onProject,
}: Pick<InProject, 'project' | 'projects' | 'onProject'>) {
  return (
    <Field label="Project">
      {(control) => (
        <Select {...control} value={project} onChange={(event) => onProject(event.target.value)}>
          {projects.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** Where the choice starts. A low finding is no reason to put other work aside. */
const priorityFor: Record<Severity, Priority> = {
  critical: 'urgent',
  high: 'high',
  medium: 'normal',
  low: 'low',
};

const newTask = z.strictObject({
  title: Title,
  ownerId: findings.plan.body.shape.ownerId,
  priority: Priority,
  startsOn: Day,
  endsOn: Day,
});

function NewTask({
  finding,
  formId,
  onForm,
  project,
  today,
  onClose,
  ...rest
}: InProject & { today: string }) {
  const { slug: org } = useOrganization();
  const announce = useAnnounce();
  const { params, put, ...shared } = useFindingForm(finding);
  const query = useQuery(projectQuery(org, project));
  const people = query.data?.people;
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: newTask,
    defaultValues: {
      title: finding.title,
      ownerId: finding.owner.id,
      priority: priorityFor[finding.severity],
      startsOn: today,
      // Ending on the due date is the latest that keeps it.
      endsOn: finding.dueOn > today ? finding.dueOn : today,
    },
    send: (body, version) =>
      call(findings.plan, { params, body: { ...body, project: Slug.parse(project), version } }),
    onDone: (saved) => {
      put(saved);
      announce(`The fix of ${sd(saved.number)} is planned.`);
      onClose();
    },
    ...shared,
  });
  const [endsOn, ownerId] = form.watch(['endsOn', 'ownerId']);
  // The list of another project may not have the chosen person. What is not shown is not sent.
  const ownerGone = Boolean(people && ownerId && !people.some(({ id }) => id === ownerId));
  useEffect(() => {
    if (ownerGone) form.setValue('ownerId', '');
  }, [ownerGone, form]);
  const loading = !people && query.isFetching;
  useFormState(onForm, pending || loading, problem);

  return (
    <form
      id={formId}
      method="post"
      noValidate
      onSubmit={(event) => {
        if (people) return submit(event);
        // Nobody is sent as the owner whom the field does not show.
        event.preventDefault();
        void query.refetch();
      }}
      className="grid gap-4"
    >
      <ProjectField project={project} {...rest} />
      <Field label="Title" error={errors.title?.message}>
        {(control) => <Input {...control} {...form.register('title')} autoComplete="off" />}
      </Field>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Owner" error={errors.ownerId?.message}>
          {(control) => (
            <Select
              {...control}
              {...form.register('ownerId')}
              // Set here and not by the form, so that new choices need no new field.
              value={people ? ownerId : ''}
              disabled={!people}
            >
              {people?.some(({ id }) => id === ownerId) || (
                <option value="">{loading ? 'Loading' : 'Choose someone'}</option>
              )}
              {people?.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority" error={errors.priority?.message}>
          {(control) => (
            <Select {...control} {...form.register('priority')}>
              {Priority.options.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityName[priority]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Start date" error={errors.startsOn?.message}>
          {(control) => <DateInput {...control} {...form.register('startsOn')} />}
        </Field>
        <Field
          label="End date"
          hint={
            endsOn > finding.dueOn
              ? `The finding is due before that, on ${dayText(finding.dueOn)}.`
              : `The finding is due on ${dayText(finding.dueOn)}.`
          }
          error={errors.endsOn?.message}
        >
          {(control) => <DateInput {...control} {...form.register('endsOn')} />}
        </Field>
      </div>
      {query.isError && !people && <LoadProblem failure={query.error} retry={query.refetch} />}
    </form>
  );
}

const otherTask = z.strictObject({
  taskId: findings.link.body.shape.taskId,
  reason: findings.link.body.shape.reason,
});

function OtherTask({
  finding,
  formId,
  onForm,
  project,
  unlink,
  onClose,
  ...rest
}: InProject & { unlink: boolean }) {
  const { slug: org } = useOrganization();
  const announce = useAnnounce();
  const { params, put, ...shared } = useFindingForm(finding);
  const query = useInfiniteQuery({
    ...tasksQuery(org, { project, unfinished: 'true', limit: 100 }),
    enabled: !unlink,
  });
  useAllPages(query);
  const tasks = query.data?.filter(({ id }) => id !== finding.task?.id);
  const { form, errors, problem, pending, submit } = useApiForm({
    schema: otherTask,
    defaultValues: {
      taskId: unlink ? null : ('' as string | null),
      reason: undefined as string | undefined,
    },
    send: ({ reason, ...body }, version) =>
      call(findings.link, { params, body: { ...body, version, ...(reason && { reason }) } }),
    onDone: (saved) => {
      put(saved);
      announce(
        unlink
          ? `${sd(saved.number)} has no task now.`
          : `The fix of ${sd(saved.number)} is planned.`,
      );
      onClose();
    },
    ...shared,
  });
  // The task of the project before, or one that was finished meanwhile. What is not shown is not sent.
  const taskId = form.watch('taskId');
  const taskGone = Boolean(taskId) && !tasks?.some(({ id }) => id === taskId);
  useEffect(() => {
    if (taskGone) form.setValue('taskId', '');
  }, [taskGone, form]);
  // Tasks arrive in pages. The ones that came before a failure can be chosen.
  const loading = !unlink && !query.isError && (!tasks || query.hasNextPage);
  useFormState(onForm, pending || loading, problem ?? query.error?.message);

  return (
    <form id={formId} method="post" noValidate onSubmit={submit} className="grid gap-4">
      {!unlink && (
        <>
          <ProjectField project={project} {...rest} />
          <Field
            label="Task"
            hint={
              tasks &&
              !query.hasNextPage &&
              (tasks.length
                ? `The finding is due on ${dayText(finding.dueOn)}.`
                : 'This project has no other unfinished task.')
            }
            error={errors.taskId?.message}
          >
            {(control) => (
              <Select
                {...control}
                {...form.register('taskId')}
                value={taskId ?? ''}
                disabled={loading || !tasks}
              >
                <option value="">{loading ? 'Loading' : 'Choose a task'}</option>
                {tasks?.map(({ id, title, endsOn }) => (
                  <option key={id} value={id}>
                    {title}, ends {dayText(endsOn)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      )}
      {finding.planned && (
        <Field
          label="Reason"
          hint="Why the plan changes. Everyone who sees the finding can read this."
          error={errors.reason?.message}
        >
          {(control) => (
            <Textarea
              {...control}
              {...form.register('reason', { setValueAs: (text?: string) => text || undefined })}
            />
          )}
        </Field>
      )}
      {finding.taskAlsoFixes.length > 0 && !unlink && (
        <p className="text-sm text-soft">
          Its task also fixes {count(finding.taskAlsoFixes.length, 'other open finding')}, which{' '}
          {finding.taskAlsoFixes.length === 1 ? 'stays' : 'stay'} there.
        </p>
      )}
    </form>
  );
}
