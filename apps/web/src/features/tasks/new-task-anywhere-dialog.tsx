'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { LoadingDialog } from '@/components/loading-dialog';
import { Field, Select } from '@/components/ui/field';
import { Modal, type FocusTarget } from '@/components/ui/modal';
import { useOrganization } from '@/lib/organization';
import { useAllPages } from '@/lib/use-all-pages';
import { projectQuery, projectsQuery } from '@/queries/work';
import { NewTaskDialog } from './new-task-dialog';

interface Props {
  opener: FocusTarget;
  onClose: () => void;
  onFailure: () => void;
}

/** A new task from a page that belongs to no project, so the project is its first question. */
export function NewTaskAnywhereDialog(props: Props) {
  const { slug: org } = useOrganization();
  const projects = useInfiniteQuery(projectsQuery(org, 'active'));
  useAllPages(projects);
  const [chosen, setChosen] = useState<string>();
  const slug = chosen ?? projects.data?.[0]?.slug;
  // The last one stays until the people of the new one are here, so that nothing typed is lost.
  const project = useQuery({
    ...projectQuery(org, slug ?? ''),
    enabled: slug !== undefined,
    placeholderData: (last) => last,
  });

  if (projects.data?.length === 0)
    return (
      <Modal title="New task" {...props}>
        <p className="text-soft">
          There is no active project that you can see. Create one first, then add its tasks.
        </p>
      </Modal>
    );
  if (!projects.data || !project.data)
    return (
      <LoadingDialog
        title="New task"
        failure={projects.error ?? project.error}
        retry={() => {
          if (projects.isError) void projects.refetch();
          if (project.isError) void project.refetch();
        }}
        {...props}
      />
    );
  return (
    <NewTaskDialog
      {...props}
      project={project.data}
      waiting={project.data.slug !== slug}
      chooser={
        <Field label="Project" error={project.error?.message}>
          {(control) => (
            <Select {...control} value={slug} onChange={(event) => setChosen(event.target.value)}>
              {projects.data.map((one) => (
                <option key={one.slug} value={one.slug}>
                  {one.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      }
    />
  );
}
