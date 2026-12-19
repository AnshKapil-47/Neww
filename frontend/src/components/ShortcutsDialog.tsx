import { modKey } from '../lib/platform';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Kbd } from './ui/kbd';

const ROWS: [string, string[]][] = [
  ['Open the command menu', [modKey, 'K']],
  ['Collapse or expand the sidebar', [modKey, 'B']],
  ['Send a message', ['Enter']],
  ['New line in a message', ['Shift', 'Enter']],
  ['Close a dialog or menu', ['Esc']],
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <ul className="mt-4 divide-y divide-line">
          {ROWS.map(([label, keys]) => (
            <li key={label} className="flex items-center justify-between py-2.5 text-sm text-fg-2">
              {label}
              <span className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
