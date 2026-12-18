/**
 * Minimal Spring AntPathMatcher: `?` one char, `*` within a segment, `**` any number of segments.
 * Used by the gateway public-route allowlist (SecurityProperties.publicRoutes).
 */
export function antMatch(pattern: string, path: string): boolean {
  const regex = new RegExp(`^${antToRegexSource(pattern)}$`);
  return regex.test(path);
}

function antToRegexSource(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        // `/**` also matches the bare prefix: "/auth/**" matches "/auth" and "/auth/x/y".
        const prevSlash = out.endsWith('/');
        i++;
        if (pattern[i + 1] === '/') {
          i++;
          out += '(?:.*/)?'; // "**/" -> zero or more whole segments
        } else if (prevSlash) {
          out = out.slice(0, -1) + '(?:/.*)?';
        } else {
          out += '.*';
        }
      } else {
        out += '[^/]*';
      }
    } else if (c === '?') {
      out += '[^/]';
    } else {
      out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return out;
}

export const matchesAny = (patterns: readonly string[], path: string): boolean =>
  patterns.some((p) => antMatch(p, path));
