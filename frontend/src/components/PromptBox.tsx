import { ArrowUp, ChevronDown, Loader2, Mic, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { useSpeechInput } from '../lib/speech';
import { useTypewriter } from '../lib/typewriter';
import { Button } from './ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './ui/dropdown';
import { Tip } from './ui/tooltip';

interface Props {
  value: string;
  onChange(value: string): void;
  onSubmit(): void;
  busy?: boolean;
  /** cycles through these as an animated placeholder while the box is empty and unfocused */
  suggestions?: string[];
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  inputRef?: Ref<HTMLTextAreaElement>;
  'aria-label'?: string;
}

/**
 * The big rounded prompt field used on the landing page, sign-in art, dashboard and closing banner.
 * Enter sends, Shift+Enter adds a line. The microphone appears only in browsers with speech recognition.
 */
export function PromptBox({ value, onChange, onSubmit, busy, suggestions, placeholder = 'Ask Lovable to create a web app that…', autoFocus, className, inputRef, ...rest }: Props) {
  const local = useRef<HTMLTextAreaElement | null>(null);
  const [focused, setFocused] = useState(false);
  const typed = useTypewriter(suggestions ?? [], !!suggestions && !focused && value === '');
  const speech = useSpeechInput((t) => onChange(value ? `${value} ${t}` : t));
  const canSend = value.trim().length > 0 && !busy;

  useLayoutEffect(() => {
    const el = local.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.35))}px`;
  }, [value]);

  const setRefs = (el: HTMLTextAreaElement | null): void => {
    local.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) (inputRef as { current: HTMLTextAreaElement | null }).current = el;
  };

  return (
    <form
      className={cn('w-full rounded-prompt bg-surface p-3 text-left shadow-prompt ring-1 ring-line/60 transition-shadow focus-within:ring-2 focus-within:ring-accent/30', className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSubmit();
      }}
    >
      <textarea
        ref={setRefs}
        rows={1}
        value={value}
        autoFocus={autoFocus}
        aria-label={rest['aria-label'] ?? 'Describe what you want to build'}
        placeholder={suggestions && !focused && value === '' ? typed : placeholder}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        className="block max-h-[35svh] min-h-[40px] w-full resize-none bg-transparent px-2 pt-1.5 text-base leading-6 text-fg outline-none placeholder:text-fg-4"
      />
      <div className="mt-1 flex items-center gap-1">
        <Tip label="Start from a template" side="bottom">
          <Link
            to="/templates"
            aria-label="Start from a template"
            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-surface/80 text-fg-2 shadow-surface transition-colors hover:bg-well hover:text-fg"
          >
            <Plus size={16} />
          </Link>
        </Tip>
        <div className="ml-auto flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-sm text-fg-2 outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.06]">
              Build <ChevronDown size={13} className="text-fg-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuRadioGroup value="build">
                <DropdownMenuRadioItem value="build" className="items-start">
                  <span className="flex flex-col"><span>Build</span><span className="text-xs text-fg-4">Make changes directly</span></span>
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="chat" disabled className="items-start">
                  <span className="flex flex-col"><span>Chat</span><span className="text-xs text-fg-4">Coming soon</span></span>
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="plan" disabled className="items-start">
                  <span className="flex flex-col"><span>Plan</span><span className="text-xs text-fg-4">Coming soon</span></span>
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {speech.supported && !canSend && !busy && (
            <Tip label={speech.listening ? 'Stop dictation' : 'Dictate your prompt'}>
              <Button type="button" variant="ghost" size="icon" aria-label={speech.listening ? 'Stop dictation' : 'Dictate your prompt'} aria-pressed={speech.listening} onClick={speech.toggle} className={cn(speech.listening && 'bg-danger/10 text-danger-fg hover:bg-danger/15')}>
                <Mic size={16} className={cn(speech.listening && 'animate-pulse')} />
              </Button>
            </Tip>
          )}
          {(canSend || busy || !speech.supported) && (
            <Button type="submit" size="icon" aria-label={busy ? 'Creating project' : 'Send'} disabled={!canSend} className="ml-0.5">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={17} strokeWidth={2.4} />}
            </Button>
          )}
        </div>
      </div>
      {speech.error && <p role="alert" className="px-2 pt-2 text-xs text-danger-fg">{speech.error}</p>}
    </form>
  );
}
