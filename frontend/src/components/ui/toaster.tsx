import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';
import { useTheme } from '../../lib/theme';

/** Toasts styled with the app tokens. */
export function Toaster() {
  const { resolved } = useTheme();
  const vars = {
    '--normal-bg': 'oklch(var(--bg-secondary))',
    '--normal-text': 'oklch(var(--fg-primary))',
    '--normal-border': 'oklch(var(--border))',
    '--border-radius': '16px',
  } as CSSProperties;
  return <Sonner theme={resolved} position="bottom-right" style={vars} toastOptions={{ classNames: { toast: 'font-sans shadow-float', description: '!text-fg-3' } }} />;
}
