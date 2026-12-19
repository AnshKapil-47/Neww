import Editor, { type OnMount } from '@monaco-editor/react';
import { useEffect, useRef } from 'react';
import { useTheme } from '../lib/theme';
import './monaco-setup';
import { languageFor } from './monaco-setup';

type MonacoEditor = Parameters<OnMount>[0];

interface Props {
  path: string;
  value: string;
  /** true while the model is still writing this file: the editor follows the last line */
  streaming: boolean;
}

/** Read-only Monaco editor. Loaded lazily (React.lazy) so the home/login pages stay small. */
export default function CodeEditor({ path, value, streaming }: Props) {
  const editorRef = useRef<MonacoEditor | null>(null);
  const { resolved } = useTheme();

  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || !streaming) return;
    const last = ed.getModel()?.getLineCount() ?? 1;
    ed.revealLine(last); // keep the view on the line being written
  }, [value, streaming]);

  return (
    <Editor
      height="100%"
      theme={resolved === 'dark' ? 'lovable-dark' : 'lovable-light'}
      path={path}
      language={languageFor(path)}
      value={value}
      loading={<p className="p-6 text-sm text-fg-3">Loading editor…</p>}
      onMount={(ed) => { editorRef.current = ed; }}
      options={{
        readOnly: true,
        domReadOnly: true,
        minimap: { enabled: false },
        fontSize: 13,
        lineHeight: 21,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontLigatures: false,
        lineNumbers: 'on',
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderLineHighlight: 'none',
        padding: { top: 14, bottom: 14 },
        wordWrap: 'off',
        tabSize: 2,
        smoothScrolling: true,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      }}
    />
  );
}
