import { useId, useMemo } from 'react';
import { cn } from '../lib/cn';
import { HERO_ART_VIEWS, heartsMarkup, type HeroArtView } from '../lib/hero-art';

interface Props {
  /** Which crop of the artwork to show: `hero` for the landing page, `band` for the wider, lower closing banner. */
  view?: HeroArtView;
  /** Slow one-off drift, as on the landing hero. */
  drift?: boolean;
  className?: string;
}

/**
 * Soft blue / pink / red / orange glow. Fills its (positioned) parent, covers it at any size, and lets whatever
 * colour is behind it show through, so it works on paper and in dark mode.
 */
export function HeroArt({ view = 'hero', drift = false, className }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  // Static markup from our own generator (no user input), so setting innerHTML is safe here.
  const markup = useMemo(() => heartsMarkup(`a${id}`), [id]);
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <svg
        focusable="false"
        viewBox={HERO_ART_VIEWS[view]}
        preserveAspectRatio="xMidYMax slice"
        className={cn('absolute inset-0 size-full', drift && 'hero-drift')}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    </div>
  );
}
