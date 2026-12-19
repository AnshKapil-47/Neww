import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/* ---------- tiny illustrated app mock-ups, drawn with divs and SVG (no images) ---------- */

const Flower = ({ size, color = '#f7f2e7' }: { size: number; color?: string }) => (
  <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden>
    {Array.from({ length: 8 }, (_, i) => (
      <ellipse key={i} cx="0" cy="-25" rx="14" ry="25" fill={color} transform={`rotate(${i * 45})`} />
    ))}
  </svg>
);
const Bar = ({ w, className }: { w: number | string; className?: string }) => <div className={cn('h-1.5 rounded-full bg-white/70', className)} style={{ width: w }} />;

function PhoneDark() {
  return (
    <div className="h-[328px] w-[157px] rounded-[26px] bg-[#1d1c1b] p-3.5 shadow-float">
      <div className="mx-auto mb-3 h-[18px] w-16 rounded-full bg-black" />
      <div className="mb-2.5 flex items-center gap-2">
        <div className="h-5 w-5 rounded-full bg-gradient-to-br from-pink-400 to-rose-500" />
        <div><Bar w={46} className="mb-1" /><Bar w={30} className="bg-white/30" /></div>
      </div>
      <div className="grid aspect-square place-items-center rounded-2xl bg-gradient-to-br from-[#4d8bff] via-[#ff85e5] to-[#fe1766]"><Flower size={72} /></div>
      <div className="mt-3 flex gap-1.5"><span className="h-2 w-2 rounded-full bg-white/30" /><span className="h-2 w-2 rounded-full bg-white/30" /><span className="h-2 w-2 rounded-full bg-white/30" /></div>
      <Bar w={110} className="mt-3 bg-white/50" />
      <Bar w={72} className="mt-2 bg-white/25" />
      <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-white/60" />
    </div>
  );
}

function PhoneLight() {
  return (
    <div className="h-[328px] w-[157px] rounded-[26px] border border-line bg-white p-3.5 shadow-surface">
      <div className="mx-auto mb-3 h-[18px] w-16 rounded-full bg-[#1d1c1b]" />
      <div className="mb-2.5 flex items-center gap-2">
        <div className="h-5 w-5 rounded-full bg-gradient-to-br from-pink-400 to-rose-500" />
        <div className="h-1.5 w-12 rounded-full bg-black/10" />
      </div>
      <div className="relative grid h-[190px] place-items-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#4d8bff] via-[#d56df0] to-[#fe1766]">
        <svg viewBox="0 0 32 32" width="58" aria-hidden><path d="M16 29C9 24 3 19 3 12 3 8 6 5 10 5c2.200 0 4.200 1 6 3 1.800-2 3.800-3 6-3 4 0 7 3 7 7 0 7-6 12-13 17z" fill="#f7f2e7" /></svg>
        <div className="absolute inset-x-5 bottom-3.5 h-7 rounded-full bg-[#f7f2e7]" />
      </div>
      <div className="mt-3 h-8 rounded-full border border-black/10" />
      <div className="mx-auto mt-4 h-1 w-20 rounded-full bg-black/80" />
    </div>
  );
}

function ChartCard() {
  return (
    <div className="h-[125px] w-[200px] rounded-2xl border border-line bg-white p-3.5 shadow-surface">
      <div className="h-1.5 w-14 rounded-full bg-black/15" />
      <div className="mt-2 text-[22px] font-semibold text-neutral-800" style={{ letterSpacing: '-0.04em' }}>$1M</div>
      <svg viewBox="0 0 170 44" className="mt-1 w-full" aria-hidden>
        <defs><linearGradient id="chart-g" x1="0" x2="1"><stop offset="0" stopColor="#4d6bff" /><stop offset="0.6" stopColor="#ff4fd8" /><stop offset="1" stopColor="#ff6e1d" /></linearGradient></defs>
        <path d="M2 34 C 20 30, 34 40, 54 33 S 88 22, 106 28 S 140 18, 166 10" fill="none" stroke="url(#chart-g)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="166" cy="10" r="3" fill="#ff6e1d" />
      </svg>
    </div>
  );
}

function ToggleBar() {
  return (
    <div className="flex h-[50px] w-[200px] items-center gap-2.5 rounded-xl bg-[#1d1c1b] px-2.5 shadow-float">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/10"><svg viewBox="0 0 32 32" width="14" aria-hidden><path d="M16 29C9 24 3 19 3 12 3 8 6 5 10 5c2.200 0 4.200 1 6 3 1.800-2 3.800-3 6-3 4 0 7 3 7 7 0 7-6 12-13 17z" fill="#f7f2e7" /></svg></div>
      <div className="flex-1"><Bar w={64} className="mb-1.5 bg-white/80" /><Bar w={40} className="bg-white/25" /></div>
      <div className="flex h-5 w-9 items-center justify-end rounded-full bg-gradient-to-r from-[#ff6e1d] to-[#fe1766] px-0.5"><span className="h-4 w-4 rounded-full bg-white" /></div>
    </div>
  );
}

function FilterBar() {
  return (
    <div className="flex h-[50px] w-[200px] items-center gap-1.5 rounded-xl bg-[#1d1c1b] px-2.5 shadow-float">
      <div className="grid h-7 flex-1 place-items-center rounded-full bg-gradient-to-r from-[#fe1766] to-[#ff4d6d]"><Bar w={26} /></div>
      <div className="grid h-7 flex-1 place-items-center rounded-full border border-white/20"><Bar w={22} className="bg-white/50" /></div>
      <div className="grid h-7 flex-1 place-items-center rounded-full border border-white/20"><Bar w={22} className="bg-white/50" /></div>
    </div>
  );
}

const HABIT_TONES = ['bg-black/[0.07]', 'bg-[#4d6bff]', 'bg-[#a35bff]', 'bg-[#ff4fd8]', 'bg-[#fe1766]'];
function HabitGrid() {
  return (
    <div className="h-[125px] w-[200px] rounded-2xl border border-line bg-white p-3 shadow-surface">
      <div className="mb-2 h-1.5 w-16 rounded-full bg-black/15" />
      <div className="grid grid-cols-[repeat(14,1fr)] gap-[3px]">
        {Array.from({ length: 70 }, (_, i) => {
          const level = (i * 7 + ((i * i) % 11)) % 5;
          return <span key={i} className={cn('aspect-square rounded-[3px]', HABIT_TONES[i % 14 < 3 && i < 28 ? 0 : level])} />;
        })}
      </div>
    </div>
  );
}

function PlanCard() {
  return (
    <div className="h-[328px] w-[200px] rounded-2xl bg-[#1d1c1b] p-4 shadow-float">
      <div className="flex gap-1.5"><span className="h-2 w-2 rounded-full bg-white/80" /><span className="h-2 w-2 rounded-full bg-white/30" /><span className="h-2 w-2 rounded-full bg-white/30" /></div>
      <div className="mt-6 text-[26px] font-semibold text-white" style={{ letterSpacing: '-0.04em' }}>Q4 plan</div>
      <div className="mt-2 flex items-center gap-2"><span className="h-4 w-4 rounded-full bg-gradient-to-br from-[#ff85e5] to-[#fe1766]" /><Bar w={90} className="bg-white/50" /></div>
      <div className="mt-4 space-y-2"><Bar w="100%" className="bg-white/30" /><Bar w="86%" className="bg-white/30" /><Bar w="92%" className="bg-white/30" /></div>
      <div className="mt-4 h-[86px] rounded-xl bg-gradient-to-br from-[#fe1766] via-[#ff6e1d] to-[#ff85e5]" />
      <ul className="mt-4 space-y-2.5">{[88, 70, 80].map((w) => <li key={w} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-white" /><Bar w={w} className="bg-white/55" /></li>)}</ul>
    </div>
  );
}

function LaunchCard() {
  return (
    <div className="relative h-[212px] w-[358px] overflow-hidden rounded-xl bg-gradient-to-br from-[#b56cff] via-[#ff5ec4] to-[#fe1766] p-4 shadow-float">
      <div className="mb-5 flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-white/80" /><span className="h-1.5 w-1.5 rounded-full bg-white/50" /><span className="h-1.5 w-1.5 rounded-full bg-white/50" /><Bar w={40} className="ml-3" /><span className="ml-auto flex gap-2"><Bar w={22} className="bg-white/40" /><Bar w={22} className="bg-white/40" /><Bar w={22} className="bg-white/40" /></span></div>
      <div className="text-[22px] font-semibold leading-[1.05] text-white" style={{ letterSpacing: '-0.04em' }}>Launch<br />week</div>
      <div className="mt-3 space-y-1.5"><Bar w={140} className="bg-white/60" /><Bar w={104} className="bg-white/35" /></div>
      <div className="mt-5 flex gap-2"><span className="h-6 w-[70px] rounded-full bg-[#f7f2e7]" /><span className="h-6 w-[70px] rounded-full border border-white/70" /></div>
      <div className="absolute -right-6 bottom-[-34px]"><Flower size={170} /></div>
    </div>
  );
}

interface Item { prompt: string; node: ReactNode }
const COLUMNS: Item[][] = [
  [{ prompt: 'Build a mobile app.', node: <PhoneDark /> }],
  [{ prompt: 'Show this month’s revenue.', node: <ChartCard /> }, { prompt: 'Let customers switch to dark mode.', node: <ToggleBar /> }],
  [{ prompt: 'Make a landing page for our summer launch.', node: <LaunchCard /> }],
  [{ prompt: 'Let shoppers filter by size.', node: <FilterBar /> }, { prompt: 'Build a habit tracker with streaks.', node: <HabitGrid /> }],
  [{ prompt: 'Design a story for socials.', node: <PhoneLight /> }],
  [{ prompt: 'Make a plan for next quarter.', node: <PlanCard /> }],
];

/** Wider than the viewport on purpose: a slow, endless strip of example apps. Each caption is a clickable prompt. */
export function Showcase({ onPick }: { onPick(prompt: string): void }) {
  const set = (hidden: boolean) => (
    <ul className="flex shrink-0 items-end gap-6 pr-6" aria-hidden={hidden || undefined}>
      {COLUMNS.map((col, ci) => (
        <li key={ci} className="flex flex-col items-start gap-5">
          {col.map((it) => (
            <div key={it.prompt} className="flex flex-col items-start gap-2.5">
              <button
                type="button"
                tabIndex={hidden ? -1 : 0}
                onClick={() => onPick(it.prompt)}
                className="rounded-full border border-line bg-surface px-3.5 py-2 text-left text-xs text-fg-2 shadow-surface transition-colors hover:border-line-strong hover:text-fg-heading"
              >
                {it.prompt}
              </button>
              {it.node}
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="marquee relative overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
      <div className="marquee-track flex w-max animate-marquee">
        {set(false)}
        {set(true)}
      </div>
    </div>
  );
}
