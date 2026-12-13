import { ShieldCheck } from 'lucide-react';

import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import '../../styles/loading.css';
import { useAppearance } from '../../ui/Appearance.tsx';
import { EvenityTicketMark } from './EvenityTicketMark.tsx';
import { LoadingProgress } from './LoadingProgress.tsx';

interface CommandCentreLoaderProps {
  readonly message?: string;
  readonly stage?: string | undefined;
  readonly progress?: number | null | undefined;
}

export function CommandCentreLoader({
  message = LOADING_MESSAGES.auth.adminInit,
  stage = LOADING_MESSAGES.auth.adminInventory,
  progress = null,
}: CommandCentreLoaderProps) {
  const { light } = useAppearance();

  return (
    <section
      className="ev-command-loader ev-route-stage"
      data-testid="route-fallback-admin"
      data-theme={light ? 'light' : 'dark'}
      role="status"
      aria-live="polite"
      aria-label="Command Centre Initialization"
    >
      <div className="ev-command-loader-card">
        <span className="ev-loader-eyebrow">Command Centre</span>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.65rem',
          }}
          aria-hidden="true"
        >
          <EvenityTicketMark size={36} light={light} />
          <ShieldCheck
            size={24}
            color={light ? '#845316' : '#D8B477'}
            strokeWidth={1.75}
          />
        </div>
        <h2 className="ev-loader-heading">{message}</h2>
        <LoadingProgress
          message={stage ?? LOADING_MESSAGES.auth.adminInventory}
          progress={progress}
          light={light}
          announce={false}
        />
      </div>
    </section>
  );
}
