export const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
/** "⌘" on Apple devices, "Ctrl" elsewhere. */
export const modKey = isMac ? '⌘' : 'Ctrl';
