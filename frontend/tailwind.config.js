import defaultTheme from 'tailwindcss/defaultTheme.js';

// Every colour is an oklch triplet defined in src/index.css (one set for light, one for .dark),
// so a component never needs a `dark:` variant for colour: the token flips by itself.
const c = (name) => `oklch(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', ...defaultTheme.fontFamily.sans],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', ...defaultTheme.fontFamily.mono],
      },
      colors: {
        depth: c('bg-depth'), // app shell / sidebar
        base: c('bg-base'),
        canvas: c('bg-primary'), // main panels
        surface: c('bg-secondary'), // cards, inputs, popovers
        paper: c('paper'), // marketing page background
        well: c('well'), // sunken cards
        inverse: c('bg-inverse'), // primary buttons
        fg: {
          DEFAULT: c('fg-primary'),
          heading: c('heading'),
          2: c('fg-secondary'),
          3: c('fg-tertiary'),
          4: c('fg-quaternary'),
          inverse: c('fg-inverse'),
        },
        line: { DEFAULT: c('border'), strong: c('border-strong') },
        accent: { DEFAULT: c('accent'), fg: c('fg-accent') },
        danger: { DEFAULT: c('destructive'), fg: c('fg-destructive') },
        success: { DEFAULT: c('positive'), fg: c('fg-positive') },
        warning: { DEFAULT: c('attention'), fg: c('fg-attention') },
        brand: { blue: '#417fff', pink: '#ff85e5', red: '#fe1766', orange: '#ff6e1d' },
      },
      borderRadius: { card: '26px', prompt: '28px' },
      boxShadow: {
        // Same recipe as the real product: a 1px ring + a short soft drop, so surfaces sit on the page without heavy shadows.
        ring: '0 0 0 1px oklch(var(--ring-color) / 0.08)',
        surface: '0 0 0 1px oklch(var(--ring-color) / 0.07), 0 1px 2px 0 oklch(0% 0 0 / 0.05)',
        float: '0 0 0 1px oklch(var(--ring-color) / 0.08), 0 8px 24px -4px oklch(0% 0 0 / 0.12), 0 2px 6px -2px oklch(0% 0 0 / 0.06)',
        prompt: '0 0 0 1px oklch(var(--ring-color) / 0.06), 0 12px 40px -12px oklch(0% 0 0 / 0.25)',
        button: 'inset 0 1px 0 0 oklch(100% 0 0 / 0.12), inset 0 -1px 0 0 oklch(0% 0 0 / 0.2)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'scale(0.96) translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        shimmer: { from: { backgroundPosition: '200% 0' }, to: { backgroundPosition: '-200% 0' } },
        caret: { '0%,49%': { opacity: '1' }, '50%,100%': { opacity: '0' } },
      },
      animation: {
        'fade-in': 'fade-in 0.15s ease-out',
        'pop-in': 'pop-in 0.16s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-up': 'slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1) both',
        marquee: 'marquee 60s linear infinite',
        shimmer: 'shimmer 2.2s linear infinite',
        caret: 'caret 1s steps(1) infinite',
      },
    },
  },
  plugins: [],
};
