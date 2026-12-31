import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface BusyOverlayProps {
  active: boolean;
  label: string;
}

export function BusyOverlay({ active, label }: BusyOverlayProps) {
  if (!active) return null;
  return (
    <div className="overlay" role="status" aria-live="polite">
      <div className="overlay__panel">
        <span className="overlay__spinner" aria-hidden="true" />
        <p className="overlay__label">{label}</p>
      </div>
    </div>
  );
}

interface AlertBarProps {
  message: string | null;
  tone?: 'error' | 'warning';
  onDismiss?: () => void;
}

export function AlertBar({ message, tone = 'error', onDismiss }: AlertBarProps) {
  if (!message) return null;
  return (
    <div className={`alert alert--${tone}`} role="alert">
      <span className="alert__text">{message}</span>
      {onDismiss && (
        <button type="button" className="alert__dismiss" onClick={onDismiss}>
          Dismiss
        </button>
      )}
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset: () => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Last line of defence: a render crash shows a recovery screen instead of the
 * white screen of death, and the booth can be handed back to the next guest.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { error: null };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[booth] React render error', error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ error: null });
    this.props.onReset();
  };

  public render(): ReactNode {
    if (!this.state.error) return this.props.children;

    return (
      <div className="crash">
        <div className="crash__panel">
          <p className="crash__eyebrow">Booth recovered</p>
          <h1 className="crash__title">Something interrupted the last photo</h1>
          <p className="crash__body">
            Nothing was lost from earlier sessions. Start again to hand the booth to the next guest.
          </p>
          <p className="crash__detail">{this.state.error.message}</p>
          <button type="button" className="booth-button booth-button--primary booth-button--lg" onClick={this.handleReset}>
            <span className="booth-button__label">Start again</span>
          </button>
          <button
            type="button"
            className="booth-button booth-button--ghost booth-button--lg"
            onClick={() => window.location.reload()}
          >
            <span className="booth-button__label">Reload booth</span>
          </button>
        </div>
      </div>
    );
  }
}
