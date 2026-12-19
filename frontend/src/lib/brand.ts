/** Product name shown in the UI. Set VITE_APP_NAME to rebrand without touching components. */
const fromEnv = (import.meta.env['VITE_APP_NAME'] as string | undefined)?.trim();
export const BRAND: string = fromEnv ? fromEnv : 'Lovable';
