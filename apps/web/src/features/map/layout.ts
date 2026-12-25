import type { Finding } from '@sentineldesk/contracts';

/** What the map shows. More would be a wall of boxes. The list has all of them. */
export const onMap = { open: 'true', limit: 100 } as const;

/** A node is one box on the map: a project, a task, a finding or a system. */
export interface MapNode {
  id: string;
  column: 0 | 1 | 2 | 3;
  /** The middle, counted in rows from the top. */
  row: number;
  /** The findings that go through it. */
  findings: Finding[];
}
export interface MapLine {
  id: string;
  from: MapNode;
  to: MapNode;
  /** The findings that this line belongs to. */
  findings: Finding[];
  /** R8: a finding is due before the task ends. */
  conflict: boolean;
}

export const nodeIds = ({ number, task, planned, system }: Finding) => ({
  project: task ? `project ${task.project.slug}` : undefined,
  // Every finding without a visible task has its own box, so that none of them looks shared.
  task: task ? `task ${task.id}` : `${planned ? 'hidden' : 'none'} ${number}`,
  finding: `finding ${number}`,
  system: `system ${system.id}`,
});

const middle = (rows: number[]) => (Math.min(...rows) + Math.max(...rows)) / 2;

/**
 * One row for each finding, sorted so that lines cross as little as possible: findings of one task
 * are together, and tasks of one project too. Those without a task come last. A project or task
 * sits in the middle of its findings, and a system as near to its own as there is room.
 */
export function mapOf(findings: Finding[]): { nodes: MapNode[]; lines: MapLine[]; rows: number } {
  const place = (finding: Finding) => {
    const { task } = finding;
    return task
      ? [0, task.project.name, task.project.slug, task.endsOn, task.id]
      : [finding.planned ? 1 : 2];
  };
  const order = new Map(findings.map((finding, index) => [finding, { index, at: place(finding) }]));
  const sorted = findings.toSorted((a, b) => {
    const [one, other] = [order.get(a)!, order.get(b)!];
    for (const [index, part] of one.at.entries()) {
      const against = other.at[index];
      if (against === undefined) return 1;
      if (part !== against) return part < against ? -1 : 1;
    }
    return one.index - other.index;
  });

  const nodes = new Map<string, MapNode>();
  const lines = new Map<string, MapLine>();
  const rowsOf = new Map<string, number[]>();
  const node = (id: string, column: MapNode['column'], finding: Finding, row: number) => {
    const known = nodes.get(id) ?? { id, column, row, findings: [] };
    known.findings.push(finding);
    nodes.set(id, known);
    rowsOf.set(id, [...(rowsOf.get(id) ?? []), row]);
    return known;
  };
  const line = (from: MapNode, to: MapNode, finding: Finding, conflict = false) => {
    const id = `${from.id} ${to.id}`;
    const known = lines.get(id) ?? { id, from, to, findings: [], conflict };
    known.findings.push(finding);
    lines.set(id, known);
  };

  sorted.forEach((finding, row) => {
    const ids = nodeIds(finding);
    const task = node(ids.task, 1, finding, row);
    if (ids.project) line(node(ids.project, 0, finding, row), task, finding);
    const self = node(ids.finding, 2, finding, row);
    line(task, self, finding, finding.daysShort !== null);
    line(self, node(ids.system, 3, finding, row), finding);
  });
  for (const one of nodes.values()) one.row = middle(rowsOf.get(one.id)!);

  // Systems mix the rows of many findings, so they are pushed apart where two would overlap.
  const systems = [...nodes.values()]
    .filter(({ column }) => column === 3)
    .sort((a, b) => a.row - b.row);
  systems.forEach((one, index) => {
    const above = systems[index - 1];
    if (above) one.row = Math.max(one.row, above.row + 1);
  });
  const over = (systems.at(-1)?.row ?? 0) - Math.max(sorted.length, systems.length) + 1;
  // Back up from the bottom, for the ones that were pushed out of it.
  if (over > 0) {
    let limit = Math.max(sorted.length, systems.length) - 1;
    for (const one of systems.toReversed()) {
      one.row = Math.min(one.row, limit);
      limit = one.row - 1;
    }
  }
  return { nodes: [...nodes.values()], lines: [...lines.values()], rows: sorted.length };
}
