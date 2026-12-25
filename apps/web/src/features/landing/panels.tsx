import type { Severity } from '@sentineldesk/contracts';
import { Check, CircleSlash, RotateCcw, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Avatar } from '@/components/avatar';
import { GlassIcon } from '@/components/glass-icon';
import { SeverityName, severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { SpotlightCard } from './bits/spotlight-card';

/** An example from the product. It says so, because none of these people or projects exist. */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-panel>
      <SpotlightCard>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="font-medium">{title}</h3>
          <p className="shrink-0 text-xs text-soft">Sample data</p>
        </div>
        {children}
      </SpotlightCard>
    </div>
  );
}

const tasks = [
  {
    title: 'Scope the Reports API',
    who: 'Priya Nair',
    project: 'Tenant isolation',
    due: '2 days late',
  },
  {
    title: 'Revoke old sessions',
    who: 'Jun Park',
    project: 'Customer portal',
    due: 'Due in 5 days',
  },
  {
    title: 'Release checklist',
    who: 'Tomas Adeyemi',
    project: 'Customer portal',
    due: 'Due in 4 weeks',
  },
];

export function WorkPanel() {
  return (
    <Panel title="Next tasks">
      <ul className="grid gap-3.5">
        {tasks.map(({ title, who, project, due }) => (
          <li key={title} data-step className="flex flex-wrap items-center gap-x-3.5">
            <Avatar name={who} />
            <span className="min-w-0 flex-[1_1_9rem]">
              <span className="block font-medium">{title}</span>
              <span className="block text-sm text-soft">
                {project}, {who}
              </span>
            </span>
            <span className="shrink-0 text-sm">{due}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const chain: {
  shape: ComponentProps<typeof GlassIcon>['shape'];
  kind: string;
  name: string;
  color: string;
}[] = [
  { shape: 'project', kind: 'Project, blocked', name: 'Tenant isolation', color: 'text-blue' },
  {
    shape: 'task',
    kind: 'Task that fixes it',
    name: 'Scope the Reports API',
    color: 'text-blue',
  },
  {
    shape: 'finding',
    kind: 'Critical finding',
    name: 'Reports readable across organizations',
    color: severityStyle.critical,
  },
  { shape: 'api', kind: 'System it was found in', name: 'Reports API', color: 'text-violet' },
];

export function ChainPanel() {
  return (
    <Panel title="Where a finding belongs">
      <ol className="grid gap-3">
        {chain.map(({ shape, kind, name, color }) => (
          <li
            key={kind}
            data-step
            className="relative flex flex-wrap items-center gap-x-4 leading-snug not-first:before:absolute not-first:before:-top-2.5 not-first:before:left-7 not-first:before:h-2 not-first:before:border-l-2 not-first:before:border-blue/60"
          >
            <GlassIcon shape={shape} className={color} />
            <span className="min-w-0 flex-[1_1_9rem]">
              <span className="block text-sm text-soft">{kind}</span>
              <span className="block font-medium">{name}</span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function DatesPanel() {
  return (
    <Panel title="Sessions survive a password change">
      <dl className="grid gap-4">
        <Span name="Time to fix it" days="14 days" severity="high" length="w-[70%]" />
        <Span name="Task ends in" days="20 days" length="w-full" />
      </dl>
      <p data-step className="mt-4 border-t border-line pt-4">
        <b className="font-semibold">6 days too late.</b>{' '}
        <span className="text-soft">Move the task, or say why the finding can wait.</span>
      </p>
    </Panel>
  );
}

function Span({
  name,
  days,
  severity,
  length,
}: {
  name: string;
  days: string;
  severity?: Severity;
  length: string;
}) {
  return (
    <div>
      <dt className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-soft">
        {name}
        {severity && <SeverityName severity={severity} />}
      </dt>
      <dd>
        <span className="block font-medium">{days}</span>
        <span
          data-grow
          aria-hidden="true"
          className={cn('mt-1.5 block h-2.5 rounded-sm', length, severity ? 'bg-blue' : 'bg-field')}
        />
      </dd>
    </div>
  );
}

const proof: { Icon: LucideIcon; what: string; more: string }[] = [
  {
    Icon: RotateCcw,
    what: 'Priya Nair sends the fix to retest',
    more: 'Reports are limited to one organization.',
  },
  { Icon: CircleSlash, what: 'Priya can’t confirm it', more: 'Nobody retests their own fix.' },
  {
    Icon: Check,
    what: 'Ines Carvalho retests it: passed',
    more: 'With a description of the test and a link to the evidence.',
  },
];

export function ProofPanel() {
  return (
    <Panel title="Reports readable across organizations">
      <ol className="grid gap-4">
        {proof.map(({ Icon, what, more }) => (
          <li key={what} data-step className="flex flex-wrap items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-field bg-navy">
              <Icon aria-hidden="true" className="size-4 text-blue" />
            </span>
            <span className="min-w-0 flex-[1_1_9rem] leading-snug">
              <span className="block font-medium">{what}</span>
              <span className="block text-sm text-soft">{more}</span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
