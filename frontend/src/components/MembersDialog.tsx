import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { Member, ProjectRole } from '../lib/types';

export function MembersDialog({ projectId, canManage, onClose }: { projectId: number; canManage: boolean; onClose: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<ProjectRole, 'OWNER'>>('EDITOR');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setMembers(await api.members(projectId)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load members'); }
  }, [projectId]);
  useEffect(() => void load(), [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try { await api.invite(projectId, email.trim(), role); setEmail(''); await load(); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Could not invite'); }
  }
  async function remove(userId: number) {
    try { await api.removeMember(projectId, userId); await load(); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Could not remove'); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Share project</h2>
          <button className="btn btn-ghost px-2" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {canManage && (
          <form onSubmit={(e) => void invite(e)} className="mb-4 flex gap-2">
            <input className="input" type="email" required placeholder="teammate@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <select className="input w-28" value={role} onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}>
              <option value="EDITOR">Editor</option>
              <option value="VIEWER">Viewer</option>
            </select>
            <button className="btn btn-dark" type="submit">Invite</button>
          </form>
        )}
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <ul className="divide-y divide-zinc-100 text-sm">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center justify-between py-2">
              <div className="min-w-0"><div className="truncate font-medium">{m.name ?? m.username}</div><div className="truncate text-xs text-zinc-500">{m.username}</div></div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs">{m.projectRole}</span>
                {canManage && m.projectRole !== 'OWNER' && <button className="text-xs text-red-600 hover:underline" onClick={() => void remove(m.userId)}>Remove</button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
