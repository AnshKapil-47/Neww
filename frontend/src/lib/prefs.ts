import { useCallback, useSyncExternalStore } from 'react';

/**
 * Small per-user preferences kept in localStorage (pinned and recently viewed projects).
 * The backend has no such concept, so these live in this browser only. Keys are scoped by username so two
 * accounts sharing one browser do not see each other's pins.
 */
let scope = 'anon';
const listeners = new Set<() => void>();
const cache = new Map<string, unknown>();

const storageKey = (name: string): string => `lovable.${name}:${scope}`;

function read<T>(name: string, fallback: T): T {
  const key = storageKey(name);
  if (cache.has(key)) return cache.get(key) as T;
  let value = fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) value = JSON.parse(raw) as T;
  } catch {
    /* corrupt or unavailable: use the fallback */
  }
  cache.set(key, value);
  return value;
}
function write<T>(name: string, value: T): void {
  const key = storageKey(name);
  cache.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

/** Called by the auth provider whenever the signed-in user changes. */
export function setPrefsScope(username: string | null): void {
  const next = username ? username.toLowerCase() : 'anon';
  if (next === scope) return;
  scope = next;
  listeners.forEach((l) => l());
}

const EMPTY_IDS: number[] = [];
const EMPTY_RECENT: RecentEntry[] = [];
export interface RecentEntry {
  id: number;
  at: number;
}

export function usePinned() {
  const ids = useSyncExternalStore(subscribe, () => read<number[]>('pinned', EMPTY_IDS));
  const toggle = useCallback((id: number) => {
    const cur = read<number[]>('pinned', EMPTY_IDS);
    write('pinned', cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur]);
  }, []);
  const forget = useCallback((id: number) => write('pinned', read<number[]>('pinned', EMPTY_IDS).filter((x) => x !== id)), []);
  return { ids, isPinned: (id: number) => ids.includes(id), toggle, forget };
}

export function useRecent(): RecentEntry[] {
  return useSyncExternalStore(subscribe, () => read<RecentEntry[]>('recent', EMPTY_RECENT));
}
export function markViewed(id: number): void {
  const cur = read<RecentEntry[]>('recent', EMPTY_RECENT).filter((e) => e.id !== id);
  write('recent', [{ id, at: Date.now() }, ...cur].slice(0, 30));
}
export function forgetViewed(id: number): void {
  write('recent', read<RecentEntry[]>('recent', EMPTY_RECENT).filter((e) => e.id !== id));
}

/** Sidebar / split sizes are per browser, not per user. */
export function loadNumber(key: string, fallback: number, min: number, max: number): number {
  try {
    const n = Number(localStorage.getItem(`lovable.${key}`));
    return Number.isFinite(n) && n >= min && n <= max && localStorage.getItem(`lovable.${key}`) !== null ? n : fallback;
  } catch {
    return fallback;
  }
}
export function saveNumber(key: string, value: number): void {
  try {
    localStorage.setItem(`lovable.${key}`, String(Math.round(value)));
  } catch {
    /* ignore */
  }
}
export function loadFlag(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(`lovable.${key}`);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}
export function saveFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(`lovable.${key}`, value ? '1' : '0');
  } catch {
    /* ignore */
  }
}
