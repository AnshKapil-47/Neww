import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { ThemeToggle } from './ThemeToggle';
import { Button, buttonVariants } from './ui/button';
import { Logo } from './ui/logo';

const LINKS = [
  { to: '/#features', label: 'Features' },
  { to: '/templates', label: 'Templates' },
  { to: '/#faq', label: 'FAQ' },
];

/** Sticky top bar for the public pages: transparent over the hero, blurred paper once you scroll. */
export function MarketingHeader({ className }: { className?: string }) {
  const { session } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={cn('sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-200', scrolled || open ? 'border-b border-line bg-paper/85 backdrop-blur-xl' : 'border-b border-transparent', className)}>
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between px-6">
        <Logo />
        <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center md:flex">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="flex h-8 items-center rounded-full px-3 text-sm text-fg-2 transition-colors hover:text-fg-heading">
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle className="hidden sm:inline-flex" />
          {session ? (
            <Link to="/dashboard" className={buttonVariants({ size: 'sm' })}>Dashboard</Link>
          ) : (
            <>
              <Link to="/login" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'hidden sm:inline-flex')}>Log in</Link>
              <Link to="/signup" className={buttonVariants({ size: 'sm' })}>Get started</Link>
            </>
          )}
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </Button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="animate-fade-in border-t border-line px-4 pb-4 pt-2 md:hidden">
          {[...LINKS, ...(session ? [] : [{ to: '/login', label: 'Log in' }])].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-[15px] text-fg-2 hover:bg-fg/[0.05]">
              {l.label}
            </Link>
          ))}
          <div className="mt-1 flex items-center justify-between px-3 pt-2 text-sm text-fg-3">
            Theme <ThemeToggle />
          </div>
        </nav>
      )}
    </header>
  );
}
