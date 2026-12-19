import { File, FileCode2, FileJson, FileText, Folder, FolderOpen, Image, Palette } from 'lucide-react';
import { cn } from '../../lib/cn';

/** Icon + tint for a file, chosen from its extension. */
export function FileIcon({ path, size = 15, className }: { path: string; size?: number; className?: string }) {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const base = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  let Icon = File;
  let tint = 'text-fg-3';
  if (['ts', 'tsx'].includes(ext)) { Icon = FileCode2; tint = 'text-sky-500'; }
  else if (['js', 'jsx', 'mjs', 'cjs'].includes(ext)) { Icon = FileCode2; tint = 'text-amber-500'; }
  else if (ext === 'json' || base === '.eslintrc') { Icon = FileJson; tint = 'text-amber-600'; }
  else if (['css', 'scss', 'less'].includes(ext)) { Icon = Palette; tint = 'text-pink-500'; }
  else if (['html', 'htm'].includes(ext)) { Icon = FileCode2; tint = 'text-orange-500'; }
  else if (['md', 'mdx', 'txt'].includes(ext)) { Icon = FileText; tint = 'text-fg-3'; }
  else if (['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico'].includes(ext)) { Icon = Image; tint = 'text-emerald-500'; }
  return <Icon size={size} className={cn('shrink-0', tint, className)} />;
}

export function FolderIcon({ open, size = 15 }: { open: boolean; size?: number }) {
  const Icon = open ? FolderOpen : Folder;
  return <Icon size={size} className="shrink-0 text-fg-3" />;
}
