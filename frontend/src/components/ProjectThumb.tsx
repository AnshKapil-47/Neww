import { cn } from '../lib/cn';

const PALETTES: [string, string][] = [
  ['#ffd1a8', '#ff9fd0'],
  ['#b9d3ff', '#e1b8ff'],
  ['#ffc4c4', '#ffb170'],
  ['#a8f0d0', '#a9c8ff'],
  ['#f9d3ff', '#ffa8b8'],
  ['#ffe6a3', '#ff9fb2'],
];

/**
 * Stand-in for a screenshot: a pastel gradient with a tiny app window on it. Deterministic per project, so a card
 * always looks the same. (Real screenshots would need the preview running, which not every project has.)
 */
export function ProjectThumb({ id, className }: { id: number; className?: string }) {
  const [a, b] = PALETTES[id % PALETTES.length]!;
  const variant = id % 3;
  return (
    <div aria-hidden className={cn('relative overflow-hidden', className)} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
      <div className="absolute inset-x-[13%] bottom-0 top-[18%] overflow-hidden rounded-t-xl bg-white/95 shadow-[0_8px_30px_-8px_rgba(0,0,0,0.25)] dark:bg-[#242423]/95">
        <div className="flex items-center gap-1 border-b border-black/5 px-2.5 py-2 dark:border-white/10">
          <span className="h-1.5 w-1.5 rounded-full bg-black/15 dark:bg-white/25" />
          <span className="h-1.5 w-1.5 rounded-full bg-black/15 dark:bg-white/25" />
          <span className="h-1.5 w-1.5 rounded-full bg-black/15 dark:bg-white/25" />
        </div>
        {variant === 0 && (
          <div className="space-y-2 p-3">
            <div className="h-2.5 w-2/3 rounded-full bg-black/15 dark:bg-white/20" />
            <div className="h-2 w-1/2 rounded-full bg-black/8 dark:bg-white/10" />
            <div className="mt-3 h-12 rounded-lg" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} />
          </div>
        )}
        {variant === 1 && (
          <div className="grid grid-cols-3 gap-2 p-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 rounded-md bg-black/[0.06] dark:bg-white/10" style={i === 0 ? { background: `linear-gradient(135deg, ${a}, ${b})` } : undefined} />
            ))}
          </div>
        )}
        {variant === 2 && (
          <div className="flex gap-2 p-3">
            <div className="w-1/4 space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-2 rounded-full bg-black/10 dark:bg-white/15" />)}</div>
            <div className="flex-1 space-y-2"><div className="h-2.5 w-3/4 rounded-full bg-black/15 dark:bg-white/20" /><div className="h-14 rounded-lg" style={{ background: `linear-gradient(135deg, ${b}, ${a})` }} /></div>
          </div>
        )}
      </div>
    </div>
  );
}
