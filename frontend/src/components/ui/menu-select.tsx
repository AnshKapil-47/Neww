import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './dropdown';

export interface MenuOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface Props<T extends string> {
  value: T;
  onChange(value: T): void;
  options: MenuOption<T>[];
  /** custom trigger content; defaults to the selected label + chevron */
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
  align?: 'start' | 'center' | 'end';
}

/** A select built on the dropdown menu so it looks the same everywhere (native selects cannot be themed). */
export function MenuSelect<T extends string>({ value, onChange, options, children, className, disabled, align = 'start', ...rest }: Props<T>) {
  const current = options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={rest['aria-label']}
        className={cn('inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-fg-2 outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 disabled:pointer-events-none disabled:opacity-60 data-[state=open]:bg-fg/[0.06]', className)}
      >
        {children ?? (
          <>
            {current?.label}
            <ChevronDown size={14} className="text-fg-4" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-[12rem]">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value} disabled={o.disabled} className="items-start">
              <span className="flex flex-col">
                <span className="text-fg">{o.label}</span>
                {o.hint && <span className="text-xs text-fg-4">{o.hint}</span>}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
