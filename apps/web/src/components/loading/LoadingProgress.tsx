import { normalizeProgress } from '../../lib/loading/index.ts';
import '../../styles/loading.css';

interface LoadingProgressProps {
  readonly message: string;
  readonly progress?: number | null | undefined;
  readonly stage?: string | undefined;
  readonly compact?: boolean;
  readonly light?: boolean;
  readonly announce?: boolean;
}

export function LoadingProgress({
  message,
  progress,
  stage,
  compact = false,
  light = false,
  announce = true,
}: LoadingProgressProps) {
  const normalized = normalizeProgress(progress);
  const label =
    normalized !== null ? `${message} — ${stage ?? `${normalized}%`}` : message;

  return (
    <div
      className={
        'ev-loading-progress' + (compact ? ' ev-loading-progress--compact' : '')
      }
      data-theme={light ? 'light' : 'dark'}
      role={announce && normalized === null ? 'status' : undefined}
      aria-live={announce && normalized === null ? 'polite' : undefined}
    >
      {normalized !== null ? (
        <div
          className="ev-loading-rail"
          role="progressbar"
          aria-label={message}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={normalized}
        >
          <div
            className="ev-loading-bar-fill"
            style={{ width: `${normalized}%` }}
          />
        </div>
      ) : (
        <div className="ev-loading-rail" aria-hidden="true">
          <div className="ev-loading-bar-sweep" />
        </div>
      )}
      <p
        className="ev-loading-label"
        role={announce && normalized !== null ? 'status' : undefined}
      >
        {label}
      </p>
    </div>
  );
}
