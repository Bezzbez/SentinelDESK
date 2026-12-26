/** Written out, so that the rows do not look like a pattern. */
const widths = ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-3/5'];

/** Where a list will be: the shape of its rows, so that nothing jumps when they arrive. */
export function LoadingRows({ what }: { what: string }) {
  return (
    <div role="status" className="animate-late">
      <span className="sr-only">{what}</span>
      <div aria-hidden="true" className="rounded-xl border border-line bg-panel">
        {widths.map((width, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-6 px-5 py-4 not-first:border-t not-first:border-line"
          >
            <div className="animate-breathe grid flex-1 gap-2.5">
              <span className={`h-3.5 rounded-full bg-line ${width}`} />
              <span className="h-2.5 w-1/4 rounded-full bg-line/70" />
            </div>
            <span className="animate-breathe h-3 w-20 rounded-full bg-line/70 max-sm:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}
