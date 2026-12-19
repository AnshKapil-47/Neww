import { ChevronDown } from 'lucide-react';

const ITEMS: [string, string][] = [
  ['What can I build?', 'Websites, web apps, dashboards and internal tools: anything you can describe. The AI writes a React and Tailwind project and you refine it by chatting.'],
  ['Do I need to know how to code?', 'No. Describe what you want in plain language and ask for changes the same way. If you do code, you can read every generated file in the built-in editor.'],
  ['Can I see and copy the code?', 'Yes. Open the Code view to browse the project’s files, with syntax highlighting. Files appear there live while the AI is writing them.'],
  ['Can I build with my team?', 'Yes. Use Share to invite people by email as editors (they can chat and change the project) or viewers (read-only).'],
  ['Who can see my projects?', 'Only you and the people you invite. Everything is behind your account.'],
];

export function Faq() {
  return (
    <div className="mx-auto max-w-[760px] divide-y divide-line rounded-card border border-line bg-surface px-2">
      {ITEMS.map(([q, a]) => (
        <details key={q} className="group px-5 py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-medium text-fg-heading outline-none [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDown size={18} className="shrink-0 text-fg-4 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <p className="pb-5 pr-8 text-[15px] leading-relaxed text-fg-3">{a}</p>
        </details>
      ))}
    </div>
  );
}
