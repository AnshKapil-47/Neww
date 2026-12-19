import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../../lib/cn';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

interface ContentProps extends ComponentPropsWithoutRef<typeof D.Content> {
  /** tailwind width class, default max-w-md */
  width?: string;
  hideClose?: boolean;
}

/** Centered modal. The overlay is a grid so tall dialogs scroll instead of clipping. */
export function DialogContent({ className, children, width = 'max-w-md', hideClose, ...props }: ContentProps) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 grid animate-fade-in place-items-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[2px]">
        <D.Content className={cn('relative w-full animate-pop-in rounded-2xl border border-line bg-surface p-6 text-fg shadow-float outline-none', width, className)} {...props}>
          {children}
          {!hideClose && (
            <D.Close aria-label="Close" className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full text-fg-3 transition-colors hover:bg-fg/[0.06] hover:text-fg">
              <X size={16} />
            </D.Close>
          )}
        </D.Content>
      </D.Overlay>
    </D.Portal>
  );
}

export const DialogTitle = ({ className, ...p }: ComponentPropsWithoutRef<typeof D.Title>) => <D.Title className={cn('pr-8 text-lg font-semibold tracking-tight text-fg-heading', className)} {...p} />;
export const DialogDescription = ({ className, ...p }: ComponentPropsWithoutRef<typeof D.Description>) => <D.Description className={cn('mt-1 text-sm text-fg-3', className)} {...p} />;
