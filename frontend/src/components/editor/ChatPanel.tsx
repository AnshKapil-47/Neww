import { ArrowUp, Loader2, Mic, Sparkles, Square } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';
import { BRAND } from '../../lib/brand';
import { cn } from '../../lib/cn';
import { parseStream, segmentsFromEvents, type Segment } from '../../lib/parse';
import { useSpeechInput } from '../../lib/speech';
import { streamChat } from '../../lib/stream';
import type { ChatMessage } from '../../lib/types';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import { Tip } from '../ui/tooltip';
import { MessageParts } from './MessageParts';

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
  onBusyChange?: (busy: boolean) => void;
}

const FOLLOW_UPS = ['Add a dark mode toggle', 'Make it fully responsive', 'Add a footer with links', 'Improve the visual design'];

const UserBubble = ({ text }: { text: string }) => (
  <div className="ml-auto max-w-[88%] animate-slide-up whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-line bg-well px-3.5 py-2.5 text-sm leading-relaxed text-fg-heading">{text}</div>
);

export function ChatPanel({ projectId, canEdit, initialPrompt, onGenerated, onOpenFile, onLiveFile, onBusyChange }: Props) {
  const [history, setHistory] = useState<ChatMessage[] | null>(null);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [streamText, setStreamText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const field = useRef<HTMLTextAreaElement>(null);
  const startedInitial = useRef(false);
  const nav = useNavigate();
  const location = useLocation();
  const speech = useSpeechInput((t) => setInput((cur) => (cur ? `${cur} ${t}` : t)));

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.chatHistory(projectId));
    } catch (e) {
      setHistory((h) => h ?? []);
      setError(e instanceof ApiError ? e.message : 'Could not load the chat history');
    }
  }, [projectId]);

  useEffect(() => void loadHistory(), [loadHistory]);
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  // Follow the stream, but not if the person scrolled up to read something.
  const onScroll = () => {
    const el = scroller.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [history, streamText, pendingUser]);

  // Grow the input with its content, up to a limit.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setBusy(true);
      setError(null);
      setInput('');
      setPendingUser(message);
      setStreamText('');
      stick.current = true;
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

  const empty = history !== null && history.length === 0 && !pendingUser;
  const canSend = canEdit && input.trim().length > 0 && !busy;

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4 pt-5" aria-live="polite" aria-busy={busy}>
        {history === null && (
          <div className="space-y-4"><Skeleton className="ml-auto h-10 w-2/3" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-16" /></div>
        )}
        {empty && (
          <div className="grid place-items-center px-4 pt-[12svh] text-center">
            <span className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-orange via-brand-red to-brand-blue text-white shadow-surface"><Sparkles size={20} /></span>
            <p className="text-base font-semibold text-fg-heading">{canEdit ? `What should ${BRAND} build?` : 'No messages yet'}</p>
            <p className="mt-1 max-w-[18rem] text-sm text-fg-3">{canEdit ? 'Describe what you want, or change anything about the app, in plain language.' : 'Only people who can edit this project can chat.'}</p>
            {canEdit && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {FOLLOW_UPS.map((s) => <button key={s} type="button" onClick={() => { setInput(s); field.current?.focus(); }} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-fg-2 shadow-surface transition-colors hover:border-line-strong hover:text-fg-heading">{s}</button>)}
              </div>
            )}
          </div>
        )}
        {history?.map((m) =>
          m.role === 'USER' ? <UserBubble key={m.id} text={m.content ?? ''} /> : <MessageParts key={m.id} segments={segmentsFromEvents(m.events)} onOpenFile={onOpenFile} />,
        )}
        {pendingUser && (
          <>
            <UserBubble text={pendingUser} />
            {live.length === 0 && !error && <p className="shimmer-text flex animate-shimmer items-center gap-2 text-sm font-medium"><Loader2 size={14} className="animate-spin text-fg-3" /> Thinking…</p>}
            <MessageParts segments={live} onOpenFile={onOpenFile} />
          </>
        )}
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3.5 py-2.5 text-sm text-danger-fg">{error}</p>}
      </div>

      <form className="shrink-0 px-3 pb-3" onSubmit={(e) => { e.preventDefault(); if (canSend) void send(input); }}>
        <div className={cn('rounded-[22px] border border-line bg-surface p-2.5 shadow-surface transition-[border-color,box-shadow] focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10', !canEdit && 'opacity-70')}>
          <textarea
            ref={field}
            rows={1}
            value={input}
            disabled={!canEdit || busy}
            aria-label="Message"
            placeholder={canEdit ? `Ask ${BRAND}…` : 'You have view-only access'}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) void send(input); } }}
            className="block max-h-[180px] min-h-[36px] w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-6 text-fg outline-none placeholder:text-fg-4 disabled:cursor-not-allowed"
          />
          <div className="flex items-center justify-end gap-1">
            {speech.supported && canEdit && !busy && (
              <Tip label={speech.listening ? 'Stop dictation' : 'Dictate'}>
                <Button type="button" variant="ghost" size="icon" aria-label={speech.listening ? 'Stop dictation' : 'Dictate'} aria-pressed={speech.listening} onClick={speech.toggle} className={cn(speech.listening && 'bg-danger/10 text-danger-fg hover:bg-danger/15')}><Mic size={16} className={cn(speech.listening && 'animate-pulse')} /></Button>
              </Tip>
            )}
            {busy ? (
              <Tip label="Stop generating"><Button type="button" size="icon" aria-label="Stop generating" onClick={() => abortRef.current?.abort()}><Square size={12} fill="currentColor" /></Button></Tip>
            ) : (
              <Button type="submit" size="icon" aria-label="Send message" disabled={!canSend}><ArrowUp size={17} strokeWidth={2.4} /></Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
