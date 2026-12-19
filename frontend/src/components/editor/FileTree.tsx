import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '../../lib/cn';
import { FileIcon, FolderIcon } from './fileIcon';

interface TreeNode {
  name: string;
  path: string;
  dir: boolean;
  children: TreeNode[];
}

export function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', dir: true, children: [] };
  for (const full of paths) {
    const parts = full.split('/').filter(Boolean);
    let cur = root;
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join('/');
      const dir = i < parts.length - 1;
      let next = cur.children.find((c) => c.name === name && c.dir === dir);
      if (!next) {
        next = { name, path, dir, children: [] };
        cur.children.push(next);
      }
      cur = next;
    });
  }
  const sort = (n: TreeNode): void => {
    n.children.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    n.children.forEach(sort);
  };
  sort(root);
  return root.children;
}

interface Props {
  paths: string[];
  selected: string | null;
  onSelect(path: string): void;
  /** path currently being written by the model */
  writing?: string | null;
}

export function FileTree({ paths, selected, onSelect, writing }: Props) {
  const tree = useMemo(() => buildTree(paths), [paths]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (p: string) =>
    setCollapsed((cur) => {
      const next = new Set(cur);
      if (!next.delete(p)) next.add(p);
      return next;
    });

  const render = (nodes: TreeNode[], depth: number) =>
    nodes.map((n) => {
      const open = !collapsed.has(n.path);
      const pad = { paddingLeft: 8 + depth * 14 };
      if (n.dir) {
        return (
          <li key={n.path}>
            <button type="button" aria-expanded={open} onClick={() => toggle(n.path)} style={pad} className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] text-fg-2 outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50">
              <ChevronRight size={13} className={cn('shrink-0 text-fg-4 transition-transform', open && 'rotate-90')} />
              <FolderIcon open={open} />
              <span className="truncate">{n.name}</span>
            </button>
            {open && <ul>{render(n.children, depth + 1)}</ul>}
          </li>
        );
      }
      const isSel = n.path === selected;
      return (
        <li key={n.path}>
          <button type="button" title={n.path} aria-current={isSel || undefined} onClick={() => onSelect(n.path)} style={{ paddingLeft: pad.paddingLeft + 17 }} className={cn('flex h-7 w-full items-center gap-2 rounded-md pr-2 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/50', isSel ? 'bg-fg/[0.09] font-medium text-fg-heading' : 'text-fg-2 hover:bg-fg/[0.06]')}>
            <FileIcon path={n.path} />
            <span className="truncate">{n.name}</span>
            {writing === n.path && <span className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-warning" title="Being written" />}
          </button>
        </li>
      );
    });

  return (
    <nav aria-label="Project files" className="h-full overflow-y-auto p-2">
      {paths.length === 0 ? <p className="px-2 py-3 text-[13px] text-fg-4">No files yet.</p> : <ul>{render(tree, 0)}</ul>}
    </nav>
  );
}
