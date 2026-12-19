import * as T from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';
import { Kbd } from './kbd';

interface Props {
  label: ReactNode;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** e.g. "Ctrl B": rendered as key caps */
  shortcut?: string;
}

/** Hover/focus hint. Wraps a single focusable child. */
export function Tip({ label, children, side = 'bottom', shortcut }: Props) {
  return (
    <T.Provider delayDuration={300} skipDelayDuration={150}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content side={side} sideOffset={6} className="z-[70] flex animate-fade-in items-center gap-2 rounded-lg bg-inverse px-2.5 py-1.5 text-xs font-medium text-fg-inverse shadow-float">
            {label}
            {shortcut && (
              <span className="flex gap-1">
                {shortcut.split(' ').map((k) => (
                  <Kbd key={k} inverse>
                    {k}
                  </Kbd>
                ))}
              </span>
            )}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}
