import { useEffect, useState } from 'react';

const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Types each line out, holds it, deletes it and moves to the next: the "Ask Lovable to create a blog abo…" effect.
 * Returns the first line unchanged when `enabled` is false or the user prefers reduced motion.
 */
export function useTypewriter(lines: string[], enabled: boolean): string {
  const [text, setText] = useState(lines[0] ?? '');
  const first = lines[0] ?? '';
  const key = lines.join('\n');

  useEffect(() => {
    if (!enabled || prefersReducedMotion() || lines.length === 0) {
      setText(first);
      return;
    }
    let line = 0;
    let chars = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = (): void => {
      const current = lines[line] ?? '';
      if (!deleting) {
        chars++;
        setText(current.slice(0, chars));
        if (chars >= current.length) {
          deleting = true;
          timer = setTimeout(tick, 1800);
          return;
        }
        timer = setTimeout(tick, 34 + Math.random() * 30);
      } else {
        chars -= 2;
        setText(current.slice(0, Math.max(chars, 0)));
        if (chars <= 0) {
          deleting = false;
          chars = 0;
          line = (line + 1) % lines.length;
          timer = setTimeout(tick, 350);
          return;
        }
        timer = setTimeout(tick, 16);
      }
    };
    timer = setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [enabled, key]);

  return text;
}
