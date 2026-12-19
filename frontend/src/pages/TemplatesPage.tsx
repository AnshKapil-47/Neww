import { Loader2, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TemplateArt } from '../components/TemplateArt';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { BRAND } from '../lib/brand';
import { cn } from '../lib/cn';
import { useStartProject } from '../lib/start-project';
import { TEMPLATES, TEMPLATE_CATEGORIES, type Template, type TemplateCategory } from '../lib/templates';

/** Starter prompts: pick one to create a project and let the AI build it. Works signed in or out. */
export function TemplatesPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<TemplateCategory | 'All'>('All');
  const [open, setOpen] = useState<Template | null>(null);
  const { start, busy } = useStartProject();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATES.filter((t) => (category === 'All' || t.category === category) && (!q || `${t.title} ${t.tag} ${t.description}`.toLowerCase().includes(q)));
  }, [query, category]);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-block rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-fg-2">{BRAND} templates</span>
        <h1 className="display mt-5 text-[36px] leading-[1.05] sm:text-[48px]">Website and app templates<br />built with AI</h1>
        <p className="mt-4 text-base text-fg-3">Pick a starting point, then change anything by chatting.</p>
        <label className="relative mx-auto mt-8 block max-w-md">
          <span className="sr-only">Search templates</span>
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-4" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search templates" className="h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-[15px] outline-none transition-[border-color,box-shadow] placeholder:text-fg-4 hover:border-line-strong focus:border-accent focus:ring-4 focus:ring-accent/15" />
        </label>
      </div>

      <div role="tablist" aria-label="Categories" className="mt-10 flex flex-wrap justify-center gap-1.5">
        {(['All', ...TEMPLATE_CATEGORIES] as const).map((c) => (
          <button key={c} role="tab" aria-selected={category === c} onClick={() => setCategory(c)} className={cn('h-8 rounded-full px-4 text-sm transition-colors', category === c ? 'bg-inverse font-medium text-fg-inverse' : 'border border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg')}>
            {c}
          </button>
        ))}
      </div>

      <p className="mb-5 mt-10 text-sm text-fg-3" aria-live="polite">{shown.length} {shown.length === 1 ? 'template' : 'templates'}</p>
      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-16 text-center text-fg-3">No templates match “{query}”.</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => (
            <button key={t.id} type="button" onClick={() => setOpen(t)} className="group animate-fade-in overflow-hidden rounded-[22px] border border-line bg-surface p-2 text-left shadow-surface outline-none transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float focus-visible:ring-2 focus-visible:ring-accent/60">
              <TemplateArt kind={t.art.kind} from={t.art.from} to={t.art.to} className="aspect-[16/10] rounded-2xl" />
              <div className="px-2.5 pb-2.5 pt-3.5">
                <p className="text-xs text-fg-3">{t.tag}</p>
                <p className="mt-0.5 text-base font-semibold text-fg-heading" style={{ letterSpacing: '-0.015em' }}>{t.title}</p>
                <p className="mt-1 line-clamp-2 text-sm text-fg-3">{t.description}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={open !== null} onOpenChange={(o) => !o && !busy && setOpen(null)}>
        <DialogContent width="max-w-xl" className="p-0">
          {open && (
            <>
              <TemplateArt kind={open.art.kind} from={open.art.from} to={open.art.to} className="aspect-[16/7] rounded-t-2xl" />
              <div className="p-6">
                <DialogTitle>{open.title}</DialogTitle>
                <DialogDescription>{open.description}</DialogDescription>
                <p className="mb-1.5 mt-5 text-xs font-medium text-fg-3">The first message {BRAND} will receive</p>
                <p className="max-h-40 overflow-y-auto rounded-xl border border-line bg-well p-3.5 text-sm leading-relaxed text-fg-2">{open.prompt}</p>
                <div className="mt-6 flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setOpen(null)} disabled={busy}>Cancel</Button>
                  <Button onClick={() => void start(open.prompt)} disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />} Use this template</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
