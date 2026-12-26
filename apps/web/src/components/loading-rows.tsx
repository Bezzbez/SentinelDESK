/** Written out, so that the rows do not look like a pattern. */
const widths = ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-3/5'];

/** Where a list will be: the shape of its rows, so that nothing jumps when they arrive. */
export function LoadingRows({ what }: { what: string }) {
  return (
    <div role="status" className="animate-late">
      <span className="sr-only">{what}</span>
      <div aria-hidden="true" className="glass rounded-xl">
        {widths.map((width, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-6 px-5 py-4 not-first:border-t not-first:border-soft/15"
          >
            <div className="grid flex-1 gap-2.5">
              <span className={`glass-part h-3.5 rounded-full ${width}`} />
              <span className="glass-part h-2.5 w-1/4 rounded-full opacity-70" />
            </div>
            <span className="glass-part h-3 w-20 rounded-full opacity-70 max-sm:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}
