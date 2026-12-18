import { useState } from 'react';
import { api, ApiError } from '../lib/api';

export function PreviewPanel({ projectId, canDeploy }: { projectId: number; canDeploy: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  async function deploy() {
    setBusy(true);
    setError(null);
    try {
      setUrl((await api.deploy(projectId)).previewUrl);
      setNonce((n) => n + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Deploy failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-zinc-200 bg-white px-3 py-2">
        <button className="btn btn-dark" disabled={busy || !canDeploy} onClick={() => void deploy()}>
          {busy ? 'Starting preview…' : url ? 'Redeploy' : 'Run preview'}
        </button>
        {url && <>
          <button className="btn btn-outline" onClick={() => setNonce((n) => n + 1)}>Reload</button>
          <a className="truncate text-xs text-zinc-500 underline" href={url} target="_blank" rel="noreferrer">{url}</a>
        </>}
      </div>
      {error && <p className="m-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {url ? (
        <iframe key={nonce} src={url} title="Preview" className="min-h-0 w-full flex-1 border-0 bg-white" />
      ) : (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-zinc-500">
          {busy ? 'Booting a preview container, this can take up to a minute…' : 'Run the preview to see your app live.'}
        </div>
      )}
    </div>
  );
}
