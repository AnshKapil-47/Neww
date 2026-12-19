import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTree } from '../src/components/editor/FileTree';
import { parseBlocks, renderInline } from '../src/lib/markdown';
import { setPrefsScope, usePinned } from '../src/lib/prefs';
import { ThemeProvider, useTheme } from '../src/lib/theme';
import { timeAgo } from '../src/lib/time';

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.className = ''; });

describe('markdown', () => {
  it('splits paragraphs, lists and code fences (also an unfinished fence while streaming)', () => {
    const blocks = parseBlocks('Hello **world**\n\n- one\n- two\n\n1. first\n2. second\n\n```ts\nconst a = 1;');
    expect(blocks.map((b) => b.t)).toEqual(['p', 'ul', 'ol', 'code']);
    expect(blocks[1]).toMatchObject({ items: ['one', 'two'] });
    expect(blocks[3]).toMatchObject({ lang: 'ts', text: 'const a = 1;' });
  });
  it('renders inline code, bold, italic and https links; never raw HTML', () => {
    const { container } = render(<p>{renderInline('a `x` **b** *c* [l](https://e.com) <script>alert(1)</script> [bad](javascript:alert(1))')}</p>);
    expect(container.querySelector('code')?.textContent).toBe('x');
    expect(container.querySelector('strong')?.textContent).toBe('b');
    expect(container.querySelector('em')?.textContent).toBe('c');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://e.com');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(1); // the javascript: link stays plain text
    expect(container.textContent).toContain('<script>alert(1)</script>');
  });
});

describe('file tree', () => {
  it('nests paths and lists folders before files', () => {
    const tree = buildTree(['src/main.tsx', 'package.json', 'src/components/Button.tsx', 'index.html']);
    expect(tree.map((n) => n.name)).toEqual(['src', 'index.html', 'package.json']);
    expect(tree[0]!.children.map((n) => n.name)).toEqual(['components', 'main.tsx']);
  });
});

describe('timeAgo', () => {
  const now = Date.parse('2026-06-15T12:00:00Z');
  it('formats relative times', () => {
    expect(timeAgo('2026-06-15T11:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-06-15T09:00:00Z', now)).toBe('3 hours ago');
    expect(timeAgo('2026-06-14T12:00:00Z', now)).toBe('yesterday');
    expect(timeAgo('2026-05-01T12:00:00Z', now)).toBe('last month');
  });
});

describe('theme', () => {
  function Probe() {
    const { theme, resolved, setTheme, toggle } = useTheme();
    return (
      <>
        <span data-testid="state">{theme}/{resolved}</span>
        <button onClick={() => setTheme('dark')}>dark</button>
        <button onClick={toggle}>toggle</button>
      </>
    );
  }
  it('applies the dark class, persists the choice and toggles', () => {
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(screen.getByTestId('state').textContent).toBe('system/light');
    act(() => screen.getByText('dark').click());
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('lovable.theme')).toBe('dark');
    act(() => screen.getByText('toggle').click());
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByTestId('state').textContent).toBe('light/light');
  });
  it('restores a saved choice before the first paint', () => {
    localStorage.setItem('lovable.theme', 'dark');
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

describe('pinned projects', () => {
  it('toggles per user and keeps accounts separate', () => {
    setPrefsScope('ada@x.io');
    const { result } = renderHook(() => usePinned());
    act(() => result.current.toggle(7));
    expect(result.current.isPinned(7)).toBe(true);
    setPrefsScope('bob@x.io');
    const other = renderHook(() => usePinned());
    expect(other.result.current.isPinned(7)).toBe(false);
    act(() => result.current.toggle(7));
    setPrefsScope(null);
  });
});
