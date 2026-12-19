import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Without this a render error unmounts the whole tree and the user sees a blank white page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI crashed:', error, info.componentStack);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-svh place-items-center bg-paper p-6 text-fg">
        <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-float">
          <h1 className="text-lg font-semibold text-fg-heading">Something went wrong</h1>
          <p className="mt-1 text-sm text-fg-3">The page hit an unexpected error. Reloading usually fixes it.</p>
          <pre className="mt-4 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-well p-3 text-xs text-fg-2">{this.state.error.message}</pre>
          <div className="mt-5 flex gap-2">
            <button type="button" className="inline-flex h-9 items-center rounded-full bg-inverse px-4 text-sm font-medium text-fg-inverse" onClick={() => window.location.reload()}>Reload</button>
            <a className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm font-medium text-fg-heading" href="/">Back to home</a>
          </div>
        </div>
      </div>
    );
  }
}
