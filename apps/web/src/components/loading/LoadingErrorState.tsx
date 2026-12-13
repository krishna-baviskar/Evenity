import '../../styles/loading.css';

interface LoadingErrorStateProps {
  readonly message: string;
  readonly onRetry?: (() => void) | undefined;
  readonly retryLabel?: string;
  readonly light?: boolean;
}

export function LoadingErrorState({
  message,
  onRetry,
  retryLabel = 'Retry',
  light = false,
}: LoadingErrorStateProps) {
  return (
    <div
      className="ev-loading-error"
      role="alert"
      data-theme={light ? 'light' : 'dark'}
    >
      <p className="ev-loading-error-copy">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
