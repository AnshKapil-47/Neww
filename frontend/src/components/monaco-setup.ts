// Bundles Monaco locally (no CDN: works offline and behind TLS-inspecting proxies) and wires its web workers.
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import cssWorker from 'monaco-editor/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/language/html/html.worker?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';

self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string): Worker {
    if (label === 'json') return new jsonWorker();
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
    if (label === 'html') return new htmlWorker();
    if (label === 'typescript' || label === 'javascript') return new tsWorker();
    return new editorWorker();
  },
};

// Generated snippets reference modules Monaco cannot resolve: keep highlighting, drop the red squiggles.
// 0.58 exposes the TS service as a top-level `typescript` namespace that its d.ts does not describe yet (library boundary).
interface TsDefaults { setDiagnosticsOptions(o: object): void; setCompilerOptions(o: object): void }
const ts = (monaco as unknown as { typescript: { typescriptDefaults: TsDefaults; javascriptDefaults: TsDefaults; JsxEmit: { ReactJSX: number }; ScriptTarget: { ESNext: number } } }).typescript;
const quiet = { noSemanticValidation: true, noSyntaxValidation: true, noSuggestionDiagnostics: true };
ts.typescriptDefaults.setDiagnosticsOptions(quiet);
ts.javascriptDefaults.setDiagnosticsOptions(quiet);
ts.typescriptDefaults.setCompilerOptions({ jsx: ts.JsxEmit.ReactJSX, allowNonTsExtensions: true, target: ts.ScriptTarget.ESNext });

loader.config({ monaco });

export const languageFor = (path: string): string => {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'ts': case 'tsx': return 'typescript';
    case 'js': case 'jsx': case 'mjs': case 'cjs': return 'javascript';
    case 'json': return 'json';
    case 'css': return 'css';
    case 'scss': return 'scss';
    case 'html': case 'htm': return 'html';
    case 'md': return 'markdown';
    case 'svg': case 'xml': return 'xml';
    case 'yml': case 'yaml': return 'yaml';
    default: return 'plaintext';
  }
};
