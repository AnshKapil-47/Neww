import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setToken, setUnauthorizedHandler } from './api';
import { setPrefsScope } from './prefs';

const KEY = 'lovable.token';

export interface Session {
  token: string;
  username: string;
  name: string | null;
}
interface AuthState {
  session: Session | null;
  login(username: string, password: string): Promise<void>;
  signup(username: string, name: string, password: string): Promise<void>;
  logout(): void;
}
const Ctx = createContext<AuthState | null>(null);

/** Reads the JWT payload (claims: sub = username, name) without verifying it: the server does that. */
export function decodeSession(token: string): Session | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string; name?: string | null; exp?: number };
    if (!payload.sub || (payload.exp && payload.exp * 1000 < Date.now())) return null;
    return { token, username: payload.sub, name: payload.name ?? null };
  } catch {
    return null;
  }
}

/** "Ada Lovelace" -> "Ada"; falls back to the part of the email before the @. */
export function firstName(s: Pick<Session, 'name' | 'username'>): string {
  const base = (s.name?.trim() || s.username.split('@')[0] || 'there').split(/\s+/)[0] ?? 'there';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const stored = localStorage.getItem(KEY);
    const s = stored ? decodeSession(stored) : null;
    setToken(s?.token ?? null);
    setPrefsScope(s?.username ?? null);
    return s;
  });

  const apply = useCallback((token: string | null) => {
    const next = token ? decodeSession(token) : null;
    setToken(next ? token : null);
    setPrefsScope(next?.username ?? null);
    if (next && token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
    setSession(next);
  }, []);

  useEffect(() => setUnauthorizedHandler(() => apply(null)), [apply]);

  const value = useMemo<AuthState>(
    () => ({
      session,
      login: async (u, p) => apply((await api.login(u, p)).token),
      signup: async (u, n, p) => apply((await api.signup(u, n, p)).token),
      logout: () => apply(null),
    }),
    [session, apply],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
