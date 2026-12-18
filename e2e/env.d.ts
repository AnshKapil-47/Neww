// The frontend lib reads import.meta.env (Vite); declare just what it needs so e2e doesn't depend on vite's types.
interface ImportMetaEnv { readonly VITE_API_URL?: string; readonly VITE_API_PREFIX?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
