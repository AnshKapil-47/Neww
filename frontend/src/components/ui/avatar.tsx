import { cn } from '../../lib/cn';

const PALETTE: [string, string][] = [
  ['#ff6e1d', '#fe1766'],
  ['#417fff', '#ff85e5'],
  ['#ff85e5', '#fe1766'],
  ['#417fff', '#34d399'],
  ['#8e48ff', '#ff85e5'],
  ['#fe7b02', '#ff85e5'],
];

const hash = (s: string): number => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** Initial on a gradient picked from the name, so the same person always gets the same colour. */
export function Avatar({ name, size = 28, className }: { name: string; size?: number; className?: string }) {
  const [a, b] = PALETTE[hash(name.toLowerCase()) % PALETTE.length]!;
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: `linear-gradient(135deg, ${a}, ${b})` }}
    >
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}
