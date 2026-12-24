/** What has to be added and removed to get from one list of ids to another. */
export const difference = (before: string[], after: string[]) => ({
  added: after.filter((id) => !before.includes(id)),
  removed: before.filter((id) => !after.includes(id)),
});

/** The people to choose from, with the chosen ones who are no longer among them. */
export const withFormer = <Row extends { id: string }>(all: Row[], chosen: Row[]): Row[] => [
  ...all,
  ...chosen.filter(({ id }) => !all.some((other) => other.id === id)),
];
