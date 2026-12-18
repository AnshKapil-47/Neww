import Editor, { type OnMount } from '@monaco-editor/react';
import { useEffect, useRef } from 'react';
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

  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || !streaming) return;
    const last = ed.getModel()?.getLineCount() ?? 1;
    ed.revealLine(last); // keep the cursor of attention on the line being written
  }, [value, streaming]);

  return (
    <Editor
      height="100%"
      theme="vs-dark"
      path={path}
      language={languageFor(path)}
      value={value}
      loading={<p className="p-6 text-sm text-zinc-400">Loading editor…</p>}
      onMount={(ed) => { editorRef.current = ed; }}
      options={{
        readOnly: true,
        domReadOnly: true,
        minimap: { enabled: false },
        fontSize: 13,
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderLineHighlight: 'none',
        padding: { top: 12 },
        wordWrap: 'off',
        tabSize: 2,
      }}
    />
  );
}
