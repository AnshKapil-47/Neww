import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { parseStream, segmentsFromEvents, type Segment } from '../lib/parse';
import { streamChat } from '../lib/stream';
import type { ChatMessage } from '../lib/types';
import { SegmentView } from './SegmentView';

interface Props {
  projectId: number;
  canEdit: boolean;
  /** first prompt coming from the home page; sent once automatically */
  initialPrompt?: string | undefined;
  /** called after a generation: the saga stores files asynchronously, so the parent re-polls the file list */
  onGenerated: () => void;
  onOpenFile: (path: string) => void;
  /** the file the model is writing right now (null when idle): lets the Code tab show it live */
  onLiveFile?: (file: { path: string; content: string; done: boolean } | null) => void;
}

export function ChatPanel({ projectId, canEdit, initialPrompt, onGenerated, onOpenFile, onLiveFile }: Props) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [streamText, setStreamText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const startedInitial = useRef(false);
  const nav = useNavigate();
  const location = useLocation();

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.chatHistory(projectId));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the chat history');
    }
  }, [projectId]);

  useEffect(() => void loadHistory(), [loadHistory]);
  useEffect(() => void bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' }), [history, streamText, pendingUser]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setBusy(true);
      setError(null);
      setInput('');
      setPendingUser(message);
      setStreamText('');
      const ac = new AbortController();
      abortRef.current = ac;
      let acc = '';
      try {
        await streamChat(projectId, message, (chunk) => { acc += chunk; setStreamText(acc); }, ac.signal);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Something went wrong while generating');
      } finally {
        // The server saves the turn right after the stream ends; give it a moment, then show the saved version.
        await new Promise((r) => setTimeout(r, 600));
        await loadHistory();
        setPendingUser(null);
        setStreamText('');
        setBusy(false);
        onGenerated();
      }
    },
    [busy, projectId, loadHistory, onGenerated],
  );

  useEffect(() => {
    if (initialPrompt && canEdit && !startedInitial.current) {
      startedInitial.current = true;
      nav(location.pathname, { replace: true, state: null }); // do not resend the prompt on reload
      void send(initialPrompt);
    }
  }, [initialPrompt, canEdit, send, nav, location.pathname]);

  const live: Segment[] = parseStream(streamText);
  const lastFile = [...live].reverse().find((s) => s.kind === 'file');
  const liveKey = lastFile && lastFile.kind === 'file' ? `${lastFile.path}|${lastFile.content.length}|${lastFile.done}` : '';
  useEffect(() => {
    if (!onLiveFile) return;
    if (pendingUser && lastFile && lastFile.kind === 'file') onLiveFile({ path: lastFile.path, content: lastFile.content, done: lastFile.done });
    else if (!pendingUser) onLiveFile(null);
  }, [liveKey, pendingUser]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {history.length === 0 && !pendingUser && (
          <p className="mt-10 text-center text-sm text-zinc-500">
            {canEdit ? 'Describe what you want to build or change.' : 'No chat yet. Only people who can edit this project can chat.'}
          </p>
        )}
        {history.map((m) =>
          m.role === 'USER' ? (
            <div key={m.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2 text-sm text-white">{m.content}</div>
          ) : (
            <div key={m.id} className="space-y-2">
              {segmentsFromEvents(m.events).map((s, i) => <SegmentView key={i} segment={s} onOpenFile={onOpenFile} />)}
            </div>
          ),
        )}
        {pendingUser && (
          <>
            <div className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2 text-sm text-white">{pendingUser}</div>
            <div className="space-y-2">
              {live.length === 0 && !error && <p className="flex items-center gap-2 text-xs text-zinc-400"><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" /> Thinking…</p>}
              {live.map((s, i) => <SegmentView key={i} segment={s} onOpenFile={onOpenFile} />)}
            </div>
          </>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div ref={bottomRef} />
      </div>

      <form
        className="border-t border-zinc-200 p-3"
        onSubmit={(e) => { e.preventDefault(); void send(input); }}
      >
        <div className="flex items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 focus-within:border-zinc-900">
          <textarea
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none"
            placeholder={canEdit ? 'Ask Lovable to build or change something…' : 'You have view-only access'}
            value={input}
            disabled={!canEdit || busy}
            rows={1}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
          />
          {busy ? (
            <button type="button" className="btn btn-outline" onClick={() => abortRef.current?.abort()}>Stop</button>
          ) : (
            <button type="submit" className="btn btn-dark" disabled={!canEdit || !input.trim()}>Send</button>
          )}
        </div>
      </form>
    </div>
  );
}
