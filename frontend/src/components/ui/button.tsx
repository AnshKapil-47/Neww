import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

/** Also usable on links: <Link className={buttonVariants({ variant: 'outline' })}> */
export const buttonVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap font-medium outline-none transition-[background-color,color,box-shadow,opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-accent/50 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-inverse text-fg-inverse shadow-button hover:bg-inverse/85',
        outline: 'border border-line bg-surface text-fg-heading shadow-surface hover:border-line-strong hover:bg-well',
        soft: 'bg-fg/[0.06] text-fg hover:bg-fg/10',
        ghost: 'text-fg-2 hover:bg-fg/[0.06] hover:text-fg',
        danger: 'bg-danger text-white shadow-button hover:bg-danger/90',
        'danger-ghost': 'text-danger-fg hover:bg-danger/10',
        accent: 'bg-accent text-white shadow-button hover:bg-accent/90',
        link: 'text-fg-accent underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 gap-1.5 px-3.5 text-[13px]',
        md: 'h-9 px-4 text-sm',
        lg: 'h-11 px-6 text-[15px]',
        icon: 'h-8 w-8',
        'icon-md': 'h-9 w-9',
        'icon-sm': 'h-7 w-7',
      },
      shape: { pill: 'rounded-full', rounded: 'rounded-xl' },
    },
    defaultVariants: { variant: 'primary', size: 'md', shape: 'pill' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, shape, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />
));
Button.displayName = 'Button';
