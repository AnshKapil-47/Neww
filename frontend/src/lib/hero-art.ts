/*
 * Generator for the artwork behind the landing hero and the closing call-to-action: four nested, softly feathered
 * hearts (blue, pink, red, orange), the largest at the back. Only the top of the stack is ever in view, so what
 * you see is a set of glowing arches with a notch where the two lobes of each heart meet.
 *
 * Everything is gradients (no bitmaps, no blur filters), so it is cheap to paint, scales to any size, and takes
 * the page colour it sits on: the soft edges are alpha, which is why the same artwork works on paper and on the
 * dark theme.
 *
 * A heart is two circles (the lobes) plus a square turned 45° (the point). Each shape fades out with a smoothstep
 * ramp rather than a linear one, which is what makes the edges look like light instead of a gradient.
 *
 * This file has no imports so it can also be run directly by Node (type stripping) for visual regression checks.
 */

interface HeartSpec {
  readonly color: string;
  /** Vertical position of the heart's centre in the 1200 × 1210 canvas, and a slight horizontal stretch. */
  readonly y: number;
  readonly stretch: number;
  /** Two circles at (±x, y) with radius r. Fully opaque up to `core` of the radius, then fading to nothing. */
  readonly lobe: { readonly x: number; readonly y: number; readonly r: number; readonly core: number };
  /** Peak opacity of the heart (the pink and orange layers let a little of what is behind them through). */
  readonly peak: number;
  /** The point: a `size` square rotated 45°, squashed by `squash`, moved down by `drop`; `fade` is the soft edge. */
  readonly tip: { readonly size: number; readonly squash: number; readonly drop: number; readonly fade: number };
}

/** Back to front. */
const HEARTS: readonly HeartSpec[] = [
  { color: '#417fff', y: 834.7, stretch: 1.014, peak: 1, lobe: { x: 229, y: -226.9, r: 329, core: 0.592 }, tip: { size: 626.2, squash: 0.852, drop: 43.8, fade: 0.214 } },
  { color: '#ff85e5', y: 790.8, stretch: 1.02, peak: 0.989, lobe: { x: 195.4, y: -166.1, r: 245.2, core: 0.701 }, tip: { size: 540.8, squash: 0.962, drop: 7.1, fade: 0.135 } },
  { color: '#fe1766', y: 821.2, stretch: 1.038, peak: 1, lobe: { x: 151.4, y: -148, r: 229.2, core: 0.491 }, tip: { size: 439.2, squash: 0.73, drop: 43.9, fade: 0.265 } },
  { color: '#ff6e1d', y: 799.6, stretch: 1.085, peak: 0.998, lobe: { x: 107.1, y: -102.4, r: 181.7, core: 0.358 }, tip: { size: 364.2, squash: 0.746, drop: 24.9, fade: 0.32 } },
];

/**
 * The parts of the 1200 × 1210 canvas that each placement shows (min-x min-y width height). Together with
 * `preserveAspectRatio="xMidYMax slice"` the artwork then covers whatever box it is given.
 */
export const HERO_ART_VIEWS = {
  hero: '303.3 219.1 593.3 348.3',
  band: '179.1 326.3 841.8 292.3',
} as const;

export type HeroArtView = keyof typeof HERO_ART_VIEWS;

const STEPS = 12;
const smoothstep = (t: number): number => t * t * (3 - 2 * t);
const num = (n: number): string => String(Math.round(n * 1000) / 1000);

function stop(offset: number, color: string, opacity: number): string {
  return `<stop offset="${num(offset)}" stop-color="${color}" stop-opacity="${num(opacity)}"/>`;
}

/** Opacity runs from `peak` down to 0 between offsets `from` and 1. */
function fadeOut(from: number, color: string, peak: number): string {
  let out = '';
  for (let i = 0; i <= STEPS; i++) out += stop(from + ((1 - from) * i) / STEPS, color, peak * (1 - smoothstep(i / STEPS)));
  return out;
}

/** Opacity ramps up over the first `edge` of the way, holds, then ramps down over the last `edge`. */
function plateau(edge: number, color: string, peak: number): string {
  let up = '';
  let down = '';
  for (let i = 0; i <= STEPS; i++) {
    up += stop((edge * i) / STEPS, color, peak * smoothstep(i / STEPS));
    down += stop(1 - edge + (edge * i) / STEPS, color, peak * (1 - smoothstep(i / STEPS)));
  }
  return up + down;
}

/**
 * SVG markup (defs plus shapes) for the artwork. `prefix` makes the gradient ids unique when the artwork is on a
 * page more than once.
 */
export function heartsMarkup(prefix: string): string {
  let out = '';
  HEARTS.forEach((h, n) => {
    const id = `${prefix}${n}`;
    const half = h.tip.size / 2;
    out +=
      `<g transform="translate(600 ${num(h.y)}) scale(${num(h.stretch)} 1)">` +
      `<radialGradient id="${id}l">${fadeOut(h.lobe.core, h.color, h.peak)}</radialGradient>` +
      `<linearGradient id="${id}x">${plateau(h.tip.fade, h.color, h.peak)}</linearGradient>` +
      `<linearGradient id="${id}y" x2="0" y2="1">${plateau(h.tip.fade, '#fff', 1)}</linearGradient>` +
      `<mask id="${id}m" maskUnits="userSpaceOnUse" x="${num(-half)}" y="${num(-half)}" width="${num(h.tip.size)}" height="${num(h.tip.size)}" style="mask-type:alpha">` +
      `<rect x="${num(-half)}" y="${num(-half)}" width="${num(h.tip.size)}" height="${num(h.tip.size)}" fill="url(#${id}y)"/></mask>` +
      `<circle cx="${num(-h.lobe.x)}" cy="${num(h.lobe.y)}" r="${num(h.lobe.r)}" fill="url(#${id}l)"/>` +
      `<circle cx="${num(h.lobe.x)}" cy="${num(h.lobe.y)}" r="${num(h.lobe.r)}" fill="url(#${id}l)"/>` +
      `<g transform="translate(0 ${num(h.tip.drop)}) scale(1 ${num(h.tip.squash)}) rotate(45)">` +
      `<rect x="${num(-half)}" y="${num(-half)}" width="${num(h.tip.size)}" height="${num(h.tip.size)}" fill="url(#${id}x)" mask="url(#${id}m)"/></g>` +
      `</g>`;
  });
  return out;
}
