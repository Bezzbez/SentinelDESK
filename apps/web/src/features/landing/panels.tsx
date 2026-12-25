import type { Severity } from '@sentineldesk/contracts';
import {
  Check,
  CircleSlash,
  Folder,
  ListChecks,
  RotateCcw,
  Server,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/avatar';
import { SeverityName, severityStyle } from '@/components/severity';
import { cn } from '@/lib/cn';
import { SpotlightCard } from './bits/spotlight-card';

/** An example from the product. It says so, because none of these people or projects exist. */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-panel>
      <SpotlightCard>
        <div className="mb-4 flex items-baseline justify-between gap-4">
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
          <li key={title} data-step className="flex items-center gap-3.5">
            <Avatar name={who} />
            <span className="min-w-0 flex-1">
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

const chain: { Icon: LucideIcon; kind: string; name: string; color: string }[] = [
  { Icon: Folder, kind: 'Project, blocked', name: 'Tenant isolation', color: 'text-blue' },
  {
    Icon: ListChecks,
    kind: 'Task that fixes it',
    name: 'Scope the Reports API',
    color: 'text-blue',
  },
  {
    Icon: ShieldAlert,
    kind: 'Critical finding',
    name: 'Reports readable across organizations',
    color: severityStyle.critical,
  },
  { Icon: Server, kind: 'System it was found in', name: 'Reports API', color: 'text-violet' },
];

export function ChainPanel() {
  return (
    <Panel title="Where a finding belongs">
      <ol className="grid gap-3">
        {chain.map(({ Icon, kind, name, color }) => (
          <li
            key={kind}
            data-step
            className="relative flex items-start gap-3 rounded-lg border border-line bg-bg/70 px-3.5 py-2.5 leading-snug not-first:before:absolute not-first:before:-top-3 not-first:before:left-6 not-first:before:h-3 not-first:before:border-l not-first:before:border-field"
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.75}
              className={cn('mt-0.5 size-5 shrink-0', color)}
            />
            <span>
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
        <b className="font-semibold">6 days short.</b>{' '}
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
      <dt className="flex items-center justify-between gap-3 text-sm text-soft">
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
          <li key={what} data-step className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-field bg-navy">
              <Icon aria-hidden="true" className="size-4 text-blue" />
            </span>
            <span className="leading-snug">
              <span className="block font-medium">{what}</span>
              <span className="block text-sm text-soft">{more}</span>
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
