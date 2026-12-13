import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { EvenityTicketMark } from './EvenityTicketMark.tsx';
import { LoadingProgress } from './LoadingProgress.tsx';

interface InitialBrandFallbackProps {
  readonly message?: string;
  readonly progress?: number | null | undefined;
  readonly inline?: boolean;
}

export function InitialBrandFallback({
  message = LOADING_MESSAGES.bootstrap.initial,
  progress = null,
  inline = true,
}: InitialBrandFallbackProps) {
  const { light } = useAppearance();

  return (
    <div
      className={'ev-splash' + (inline ? ' ev-splash-fallback-inline' : '')}
      data-theme={light ? 'light' : 'dark'}
      role="status"
      aria-live="polite"
      aria-label="Preparing Evenity"
    >
      <div className="ev-splash-stage">
        <div className="ev-splash-emblem-shell" aria-hidden="true">
          <EvenityTicketMark size={40} light={light} />
        </div>
        <div className="ev-splash-identity">
          <span className="ev-splash-wordmark">Evenity</span>
          <span className="ev-splash-tagline">Go Beyond. Go Live.</span>
        </div>
        <LoadingProgress
          message={message}
          progress={progress}
          light={light}
          announce={false}
        />
      </div>
    </div>
  );
}
