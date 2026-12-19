import * as M from '@radix-ui/react-dropdown-menu';
import { Check } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../../lib/cn';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export const DropdownMenuGroup = M.Group;
export const DropdownMenuRadioGroup = M.RadioGroup;

export function DropdownMenuContent({ className, sideOffset = 6, align = 'start', ...props }: ComponentPropsWithoutRef<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        align={align}
        collisionPadding={8}
        className={cn('z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[11rem] animate-pop-in overflow-y-auto rounded-xl border border-line bg-surface p-1 text-sm text-fg shadow-float [transform-origin:var(--radix-dropdown-menu-content-transform-origin)]', className)}
        {...props}
      />
    </M.Portal>
  );
}

const item =
  'relative flex cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-fg/[0.06] [&_svg]:shrink-0 [&_svg]:text-fg-3';

export function DropdownMenuItem({ className, destructive, ...props }: ComponentPropsWithoutRef<typeof M.Item> & { destructive?: boolean }) {
  return <M.Item className={cn(item, destructive && 'text-danger-fg data-[highlighted]:bg-danger/10 [&_svg]:text-danger-fg', className)} {...props} />;
}

export function DropdownMenuRadioItem({ className, children, ...props }: ComponentPropsWithoutRef<typeof M.RadioItem>) {
  return (
    <M.RadioItem className={cn(item, 'pr-8', className)} {...props}>
      {children}
      <M.ItemIndicator className="absolute right-2.5 grid place-items-center">
        <Check size={14} className="!text-fg" />
      </M.ItemIndicator>
    </M.RadioItem>
  );
}

export const DropdownMenuLabel = ({ className, ...p }: ComponentPropsWithoutRef<typeof M.Label>) => <M.Label className={cn('px-2.5 py-1.5 text-xs font-medium text-fg-4', className)} {...p} />;
export const DropdownMenuSeparator = ({ className, ...p }: ComponentPropsWithoutRef<typeof M.Separator>) => <M.Separator className={cn('-mx-1 my-1 h-px bg-line', className)} {...p} />;
