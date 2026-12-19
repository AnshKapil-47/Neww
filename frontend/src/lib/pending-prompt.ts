const KEY = 'lovable.pendingPrompt';

/** A prompt typed on the landing page by someone who is not signed in yet: kept through sign-up. */
export function savePendingPrompt(text: string): void {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    /* ignore */
  }
}
/** Returns the saved prompt once and forgets it. */
export function takePendingPrompt(): string | null {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) sessionStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}
