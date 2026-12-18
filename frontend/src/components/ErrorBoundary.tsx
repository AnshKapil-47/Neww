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
      <div className="mx-auto mt-24 max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <h1 className="mb-2 text-lg font-semibold">Something went wrong</h1>
        <pre className="mb-4 whitespace-pre-wrap break-words text-xs">{this.state.error.message}</pre>
        <a className="btn btn-dark" href="/">Back to home</a>
      </div>
    );
  }
}
