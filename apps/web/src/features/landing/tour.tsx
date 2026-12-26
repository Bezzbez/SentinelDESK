import { DepthCarousel } from '@/components/depth-carousel';

/** Pictures of the app with its sample data: `docs/interactions.md` says how to make them again. */
const places = [
  {
    file: 'command-center',
    name: 'Command center',
    about: 'Starts with the problem that needs someone first, and shows what waits for it.',
  },
  {
    file: 'map',
    name: 'Finding map',
    about: 'Projects, tasks, findings and systems, with a line between all that belong together.',
  },
  {
    file: 'findings',
    name: 'Findings',
    about:
      'Every open problem with its severity, its owner, its due date and the task that fixes it.',
  },
  {
    file: 'board',
    name: 'Project board',
    about: 'The tasks of a project. A card goes only where the rules allow it.',
  },
  {
    file: 'audit-trail',
    name: 'Audit trail',
    about: 'Who changed what, and when. Nobody can edit it, not even an admin.',
  },
];

export const Tour = () => (
  <DepthCarousel
    label="Pages of SentinelDesk"
    cards={places.map(({ file, name, about }) => ({
      name,
      about,
      picture: (
        // Made in the right size already, and the image service of Next would need the policy opened.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/brand/tour/${file}.webp`}
          alt=""
          width={1200}
          height={750}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-auto w-full rounded-xl border border-field/70 bg-panel"
        />
      ),
    }))}
  />
);
