import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function Kbd({ children, inverse, className }: { children: ReactNode; inverse?: boolean; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 font-sans text-[11px] font-medium leading-none',
        inverse ? 'bg-fg-inverse/15 text-fg-inverse' : 'border border-line bg-well text-fg-3',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
