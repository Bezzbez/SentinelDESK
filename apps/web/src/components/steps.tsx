interface Props<Step extends string> {
  steps: readonly Step[];
  names: Record<Step, string>;
  current: Step;
}

/**
 * How far something is. Each bar is a second border over a grey one, so that it can grow with a
 * transform when the step is reached. A page that opens shows its bars full at once.
 */
export function Steps<Step extends string>({ steps, names, current }: Props<Step>) {
  const place = steps.indexOf(current);
  return (
    <ol className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === place ? 'step' : undefined}
          className="relative border-t-3 border-field pt-2 text-sm text-soft before:absolute before:inset-x-0 before:-top-[3px] before:origin-left before:scale-x-0 before:border-t-3 before:border-blue before:transition-transform before:duration-200 before:ease-out aria-[current]:font-semibold aria-[current]:text-ink data-reached:before:scale-x-100"
          data-reached={index <= place || undefined}
        >
          {names[step]}
          {index === steps.length - 1 && (
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="ml-1.5 inline size-4 fill-none stroke-blue stroke-2"
            >
              <path d="M3 8.5 6.5 12 13 4.5" pathLength="1" className="tick" />
            </svg>
          )}
        </li>
      ))}
    </ol>
  );
}
