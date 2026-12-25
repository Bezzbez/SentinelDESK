'use client';

import { projects, type ProjectDetails, type ProjectStatus } from '@sentineldesk/contracts';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useAnnounce } from '@/components/announcer';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { buttonStyle } from '@/components/ui/button';
import type { FocusTarget } from '@/components/ui/modal';
import { call } from '@/lib/api';
import { findingsPath } from '@/lib/paths';
import { count } from '@/lib/words';
import { useOrganization } from '@/lib/organization';
import { putProject } from '@/queries/work';

interface Props {
  project: ProjectDetails;
  to: ProjectStatus;
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

/** Completes, archives or reopens a project. docs/decisions.md, D25. */
export function StatusDialog({ project, to, ...shared }: Props) {
  const { slug: org } = useOrganization();
  const client = useQueryClient();
  const announce = useAnnounce();
  const { name, slug, version, tasks, findings } = project;
  const unfinished = tasks.total - tasks.done;

  const send = () =>
    call(projects.changeStatus, { params: { org, project: slug }, body: { status: to, version } });
  const done = (text: string) => (changed: ProjectDetails) => {
    putProject(client, org, changed);
    announce(text);
  };

  const openFindings = (severity = '') => (
    <Link
      href={`${findingsPath(org)}?project=${encodeURIComponent(slug)}${severity}`}
      className={buttonStyle()}
    >
      Show the open findings
    </Link>
  );

  switch (to) {
    case 'completed':
      return (
        <ConfirmDialog
          title={`Complete ${name}?`}
          action="Complete the project"
          instead={findings.critical ? openFindings('&severity=critical') : undefined}
          send={send}
          onDone={done(`${name} is completed.`)}
          {...shared}
        >
          <p className="font-medium text-ink">
            {unfinished
              ? `${count(unfinished, 'task')} of ${tasks.total} ${unfinished === 1 ? 'is' : 'are'} unfinished.`
              : tasks.total
                ? 'All of its tasks are done.'
                : 'It has no tasks.'}
          </p>
          {findings.open > 0 && (
            <p className="font-medium text-ink">
              {findings.critical
                ? `${count(findings.critical, 'critical finding is', 'critical findings are')} still open. That has to be closed first.`
                : `${count(findings.open, 'finding is', 'findings are')} still open.`}
            </p>
          )}
          <p>Nothing in the project can change after this, until someone reopens it.</p>
        </ConfirmDialog>
      );
    case 'archived':
      return (
        <ConfirmDialog
          title={`Archive ${name}?`}
          action="Archive the project"
          instead={findings.open ? openFindings() : undefined}
          send={send}
          onDone={done(`${name} is in the archive.`)}
          {...shared}
        >
          {findings.open > 0 && (
            <p className="font-medium text-ink">
              {count(findings.open, 'finding is', 'findings are')} still open. All of them have to
              be closed first.
            </p>
          )}
          <p>It moves to the archive with its tasks and history. You can reopen it later.</p>
        </ConfirmDialog>
      );
    case 'active':
      return (
        <ConfirmDialog
          title={`Reopen ${name}?`}
          action="Reopen the project"
          look="main"
          send={send}
          onDone={done(`${name} is active again.`)}
          {...shared}
        >
          <p>
            Its people can work on its tasks again. Unfinished tasks past their end date are late.
          </p>
        </ConfirmDialog>
      );
  }
}
