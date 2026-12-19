import { useId } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../lib/brand';
import { cn } from '../../lib/cn';

/** Rounded heart with the brand gradient (orange → pink → blue). */
export function HeartMark({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id={id} x1="4" y1="2" x2="26" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff6e1d" />
          <stop offset="0.45" stopColor="#fe1766" />
          <stop offset="0.8" stopColor="#ff85e5" />
          <stop offset="1" stopColor="#417fff" />
        </linearGradient>
      </defs>
      <path d="M16 29.2C9 24.2 3.2 19.2 3.2 12.2 3.2 7.8 6.6 4.6 10.6 4.6c2.2 0 4.2 1 5.4 2.8 1.2-1.8 3.2-2.8 5.4-2.8 4 0 7.4 3.2 7.4 7.6 0 7-5.8 12-12.8 17z" fill={`url(#${id})`} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('text-[19px] font-semibold text-fg-heading', className)} style={{ letterSpacing: '-0.045em' }}>{BRAND}</span>;
}

export function Logo({ to = '/', className, size = 24 }: { to?: string; className?: string; size?: number }) {
  return (
    <Link to={to} aria-label={`${BRAND} home`} className={cn('flex items-center gap-1.5 rounded-md transition-opacity hover:opacity-75', className)}>
      <HeartMark size={size} />
      <Wordmark />
    </Link>
  );
}
