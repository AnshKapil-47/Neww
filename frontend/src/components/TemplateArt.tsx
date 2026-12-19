import { cn } from '../lib/cn';
import type { ArtKind } from '../lib/templates';

const Win = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('absolute overflow-hidden rounded-t-xl bg-white/95 shadow-[0_10px_34px_-10px_rgba(0,0,0,0.35)] dark:bg-[#242423]/95', className)}>
    <div className="flex items-center gap-1 border-b border-black/5 px-2.5 py-2 dark:border-white/10">
      {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-black/15 dark:bg-white/25" />)}
    </div>
    {children}
  </div>
);
const Bar = ({ w, h = 2, c = 'bg-black/12 dark:bg-white/18' }: { w: string; h?: number; c?: string }) => <div className={cn('rounded-full', c)} style={{ width: w, height: h * 4 }} />;

/** Colourful mini-mockup used as a template thumbnail (drawn, so no image files are needed). */
export function TemplateArt({ kind, from, to, className }: { kind: ArtKind; from: string; to: string; className?: string }) {
  const grad = { background: `linear-gradient(135deg, ${from}, ${to})` };
  return (
    <div aria-hidden className={cn('relative overflow-hidden', className)} style={grad}>
      {kind === 'browser' && (
        <Win className="inset-x-[11%] bottom-0 top-[16%]">
          <div className="space-y-2 p-3">
            <Bar w="45%" h={2.5} />
            <Bar w="68%" c="bg-black/8 dark:bg-white/10" />
            <div className="mt-2 h-14 rounded-lg" style={grad} />
            <div className="flex gap-2"><div className="h-7 flex-1 rounded-md bg-black/[0.06] dark:bg-white/10" /><div className="h-7 flex-1 rounded-md bg-black/[0.06] dark:bg-white/10" /><div className="h-7 flex-1 rounded-md bg-black/[0.06] dark:bg-white/10" /></div>
          </div>
        </Win>
      )}
      {kind === 'phone' && (
        <div className="absolute inset-x-0 bottom-0 top-[12%] mx-auto w-[34%] min-w-[96px] overflow-hidden rounded-t-[22px] border-[5px] border-b-0 border-[#1d1c1b] bg-white dark:bg-[#242423]">
          <div className="mx-auto mt-1.5 h-2 w-10 rounded-full bg-[#1d1c1b]" />
          <div className="space-y-2 p-2.5">
            <Bar w="60%" h={2} />
            <div className="h-16 rounded-xl" style={grad} />
            {[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-2"><span className="h-5 w-5 rounded-full" style={grad} /><Bar w="55%" c="bg-black/10 dark:bg-white/15" /></div>)}
          </div>
        </div>
      )}
      {kind === 'dashboard' && (
        <Win className="inset-x-[8%] bottom-0 top-[14%]">
          <div className="flex h-full gap-2 p-2.5">
            <div className="w-1/5 space-y-2 pt-1">{[0, 1, 2, 3, 4].map((i) => <Bar key={i} w="100%" h={1.5} c="bg-black/10 dark:bg-white/15" />)}</div>
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-9 flex-1 rounded-md bg-black/[0.06] dark:bg-white/10" />)}</div>
              <div className="flex h-[70px] items-end gap-1.5 rounded-md bg-black/[0.04] p-2 dark:bg-white/[0.06]">
                {[40, 65, 50, 80, 60, 95, 72, 88].map((h, i) => <div key={i} className="flex-1 rounded-sm" style={{ height: `${h}%`, ...grad }} />)}
              </div>
            </div>
          </div>
        </Win>
      )}
      {kind === 'cards' && (
        <Win className="inset-x-[9%] bottom-0 top-[14%]">
          <div className="grid grid-cols-3 gap-2 p-2.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="aspect-square rounded-lg" style={i % 2 ? { background: `linear-gradient(135deg, ${to}, ${from})` } : grad} />
                <Bar w="80%" h={1.5} /><Bar w="40%" h={1.5} c="bg-black/8 dark:bg-white/10" />
              </div>
            ))}
          </div>
        </Win>
      )}
      {kind === 'board' && (
        <Win className="inset-x-[9%] bottom-0 top-[14%]">
          <div className="grid grid-cols-3 gap-2 p-2.5">
            {[3, 2, 4].map((n, c) => (
              <div key={c} className="space-y-1.5 rounded-lg bg-black/[0.04] p-1.5 dark:bg-white/[0.06]">
                <Bar w="50%" h={1.5} />
                {Array.from({ length: n }, (_, i) => <div key={i} className="rounded-md bg-white p-1.5 shadow-sm dark:bg-white/10"><Bar w="85%" h={1.5} /><div className="mt-1.5 h-1.5 w-6 rounded-full" style={grad} /></div>)}
              </div>
            ))}
          </div>
        </Win>
      )}
    </div>
  );
}
