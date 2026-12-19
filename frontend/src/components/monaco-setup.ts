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

// Editor themes that match the app's light and dark surfaces (colours are the same tokens as src/index.css, as hex).
monaco.editor.defineTheme('lovable-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#ffffff',
    'editor.foreground': '#2e2e2d',
    'editorLineNumber.foreground': '#b4b4b1',
    'editorLineNumber.activeForeground': '#636363',
    'editor.lineHighlightBackground': '#00000000',
    'editor.lineHighlightBorder': '#00000000',
    'editorIndentGuide.background1': '#efeeea',
    'editorIndentGuide.activeBackground1': '#d9d8d3',
    'editor.selectionBackground': '#1f55f126',
    'editorCursor.foreground': '#1f55f1',
    'scrollbarSlider.background': '#00000014',
    'scrollbarSlider.hoverBackground': '#00000026',
  },
});
monaco.editor.defineTheme('lovable-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#212120',
    'editor.foreground': '#e1e1e0',
    'editorLineNumber.foreground': '#5a5a58',
    'editorLineNumber.activeForeground': '#a6a6a4',
    'editor.lineHighlightBackground': '#00000000',
    'editor.lineHighlightBorder': '#00000000',
    'editorIndentGuide.background1': '#2e2e2d',
    'editorIndentGuide.activeBackground1': '#42423f',
    'editor.selectionBackground': '#749df73d',
    'editorCursor.foreground': '#749df7',
    'scrollbarSlider.background': '#ffffff14',
    'scrollbarSlider.hoverBackground': '#ffffff26',
  },
});
