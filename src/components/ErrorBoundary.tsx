import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  /** Shown in the message, e.g. the page name. */
  label: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Keeps a crash in one page from blanking the whole window. The shell (rail,
 * header, navigation) stays usable, so the user can move to another page or
 * retry this one. Remount it with a new `key` to reset it on navigation.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[SentinelOS] ${this.props.label} crashed`, error, info.componentStack);
  }

  private retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="stub" role="alert">
        <h2 className="stub-title">{this.props.label} stopped working</h2>
        <p className="stub-body">
          Something on this page failed to display. Your data is unaffected, and other pages still work.
        </p>
        <p className="stub-body mono error-detail">{error.message || "Unknown error"}</p>
        <div className="ev-actions">
          <button type="button" className="btn btn-primary" onClick={this.retry}>
            Try again
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
            Reload SentinelOS
          </button>
        </div>
      </div>
    );
  }
}
